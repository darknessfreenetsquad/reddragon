'use strict';

const { redDragon } = require('../lib/response-style');
const { requestPakidev } = require('../lib/pakidev-api');

const MAX_PROMPT_LENGTH = 1200;
const VIDEO_POLL_INTERVAL_MS = 6000;
const VIDEO_POLL_LIMIT = 20;

function clean(value, max = 220) {
  return String(value || '').replace(/[\r\n]+/g, ' ').trim().slice(0, max);
}

function parseOptions(args) {
  const options = {};
  const prompt = [];
  for (const arg of args) {
    const match = String(arg).match(/^--(duration|ratio|image|style|width|height)=(.+)$/i);
    if (!match) {
      prompt.push(arg);
      continue;
    }
    options[match[1].toLowerCase()] = match[2];
  }
  return { options, prompt: prompt.join(' ').trim() };
}

function dataOf(payload) {
  return payload?.data && typeof payload.data === 'object' ? payload.data : payload;
}

function findUrl(payload, keys) {
  const seen = new Set();
  function walk(value, depth = 0) {
    if (!value || typeof value !== 'object' || depth > 6 || seen.has(value)) return '';
    seen.add(value);
    for (const key of keys) {
      const candidate = value[key];
      if (typeof candidate === 'string' && /^https?:\/\//i.test(candidate)) return candidate;
    }
    for (const key of ['data', 'result', 'output', 'image', 'video', 'media', 'files']) {
      const found = walk(value[key], depth + 1);
      if (found) return found;
    }
    return '';
  }
  return walk(payload);
}

function apiError(error) {
  if (error?.code === 'PAKIDEV_API_KEY_MISSING') return 'Set PAKIDEV_API_KEY in your hosting panel environment variables. Get a key at https://api.pakidev.com/.';
  const status = Number(error?.response?.status);
  if (status === 401 || status === 403) return 'Pakidev rejected PAKIDEV_API_KEY. Check that the key is correct and active.';
  if (status === 429) return 'Pakidev rate limit reached. Try again later; AI video generation is limited to 5 per day per key.';
  return clean(error?.response?.data?.message || error?.response?.data?.error || error?.message || 'Unknown Pakidev error.');
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function sendAiVideo({ socket, from, msg, footer, args }) {
  const { options, prompt } = parseOptions(args);
  if (!prompt) {
    await socket.sendMessage(from, {
      text: redDragon('AI VIDEO', ['Usage: .aivideo <prompt>', 'Optional: --duration=4-12 --ratio=16:9|9:16|1:1 --image=<first-frame-url>'], footer)
    }, { quoted: msg });
    return;
  }
  if (prompt.length > MAX_PROMPT_LENGTH) {
    await socket.sendMessage(from, { text: redDragon('AI VIDEO', [`Keep the prompt under ${MAX_PROMPT_LENGTH} characters.`], footer) }, { quoted: msg });
    return;
  }
  const duration = Number(options.duration || 5);
  const aspectRatio = options.ratio || '16:9';
  if (!Number.isInteger(duration) || duration < 4 || duration > 12) {
    await socket.sendMessage(from, { text: redDragon('AI VIDEO', ['Duration must be a whole number from 4 to 12 seconds.'], footer) }, { quoted: msg });
    return;
  }
  if (!['16:9', '9:16', '1:1'].includes(aspectRatio)) {
    await socket.sendMessage(from, { text: redDragon('AI VIDEO', ['Aspect ratio must be 16:9, 9:16, or 1:1.'], footer) }, { quoted: msg });
    return;
  }

  let progress;
  try {
    const params = { prompt, duration, aspect_ratio: aspectRatio };
    if (options.image) params.image = options.image;
    const started = await requestPakidev('/aivideo', params);
    const job = dataOf(started);
    const jobId = job?.job_id || job?.jobId || job?.id;
    let videoUrl = findUrl(started, ['video_url', 'videoUrl', 'download_url', 'downloadUrl']);
    if (!videoUrl && !jobId) throw new Error(started?.message || 'Pakidev did not return a video job ID.');

    progress = await socket.sendMessage(from, {
      text: redDragon('AI VIDEO', [videoUrl ? 'Your video is ready; sending it now.' : `Video job started (${clean(job?.status || 'processing', 32)}). I’ll send it when it is ready.`], footer)
    }, { quoted: msg });

    for (let attempt = 0; !videoUrl && attempt < VIDEO_POLL_LIMIT; attempt += 1) {
      await sleep(VIDEO_POLL_INTERVAL_MS);
      const statusPayload = await requestPakidev('/aivideo/status', { id: jobId });
      const statusData = dataOf(statusPayload);
      videoUrl = findUrl(statusPayload, ['video_url', 'videoUrl', 'download_url', 'downloadUrl']);
      const status = String(statusData?.status || '').toLowerCase();
      if (videoUrl || ['completed', 'complete', 'done', 'success', 'succeeded'].includes(status)) break;
      if (['failed', 'error', 'cancelled', 'canceled'].includes(status)) {
        throw new Error(statusData?.message || statusData?.error || `Video generation ${status}.`);
      }
    }

    if (!videoUrl) {
      await socket.sendMessage(from, {
        text: redDragon('AI VIDEO', ['The video job is still processing. Please try again shortly or check the job at the Pakidev API dashboard.'], footer),
        edit: progress?.key
      }, { quoted: msg });
      return;
    }

    try {
      await socket.sendMessage(from, {
        video: { url: videoUrl },
        mimetype: 'video/mp4',
        caption: redDragon('AI VIDEO READY', [`Prompt: ${clean(prompt, 300)}`, `${duration}s · ${aspectRatio}`], footer)
      }, { quoted: msg });
    } catch (sendError) {
      console.warn('[AI VIDEO] WhatsApp media send failed; sending provider link:', sendError.message);
      await socket.sendMessage(from, { text: redDragon('AI VIDEO LINK', [videoUrl], footer) }, { quoted: msg });
    }
    await socket.sendMessage(from, {
      text: redDragon('AI VIDEO', ['Video generated and sent.'], footer),
      edit: progress?.key
    }).catch(() => {});
  } catch (error) {
    console.error('[AI VIDEO] Request failed:', error.message);
    const message = apiError(error);
    if (progress?.key) {
      await socket.sendMessage(from, { text: redDragon('AI VIDEO FAILED', [message], footer), edit: progress.key }, { quoted: msg }).catch(() => {});
    } else {
      await socket.sendMessage(from, { text: redDragon('AI VIDEO FAILED', [message], footer) }, { quoted: msg });
    }
  }
}

async function sendAiImage({ socket, from, msg, footer, args }) {
  const { options, prompt } = parseOptions(args);
  if (!prompt) {
    await socket.sendMessage(from, {
      text: redDragon('AI IMAGE', ['Usage: .aiimage <prompt>', 'Optional: --style=ghibli --width=512 --height=512'], footer)
    }, { quoted: msg });
    return;
  }
  if (prompt.length > MAX_PROMPT_LENGTH) {
    await socket.sendMessage(from, { text: redDragon('AI IMAGE', [`Keep the prompt under ${MAX_PROMPT_LENGTH} characters.`], footer) }, { quoted: msg });
    return;
  }
  const width = Number(options.width || 512);
  const height = Number(options.height || 512);
  if (![256, 512, 768, 1024].includes(width) || ![256, 512, 768, 1024].includes(height)) {
    await socket.sendMessage(from, { text: redDragon('AI IMAGE', ['Width and height must be 256, 512, 768, or 1024.'], footer) }, { quoted: msg });
    return;
  }

  try {
    const payload = await requestPakidev('/aiimage', {
      prompt,
      style: options.style || 'realistic',
      width,
      height
    });
    const imageUrl = findUrl(payload, ['image_url', 'imageUrl', 'image', 'url', 'download_url', 'downloadUrl']);
    if (!imageUrl) throw new Error(dataOf(payload)?.message || 'Pakidev did not return a recognizable image URL.');
    await socket.sendMessage(from, {
      image: { url: imageUrl },
      caption: redDragon('AI IMAGE', [`Prompt: ${clean(prompt, 300)}`, `Style: ${clean(options.style || 'realistic', 40)}`], footer)
    }, { quoted: msg });
  } catch (error) {
    console.error('[AI IMAGE] Request failed:', error.message);
    await socket.sendMessage(from, { text: redDragon('AI IMAGE FAILED', [apiError(error)], footer) }, { quoted: msg });
  }
}

module.exports = {
  commands: ['aivideo', 'aiimage'],
  async run(ctx) {
    const command = String(ctx.command || '').toLowerCase();
    if (command === 'aiimage') return sendAiImage(ctx);
    return sendAiVideo(ctx);
  },
  parseOptions,
  findUrl,
  sendAiImage,
  sendAiVideo
};
