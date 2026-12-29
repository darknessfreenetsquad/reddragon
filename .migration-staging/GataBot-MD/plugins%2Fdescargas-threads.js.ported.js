'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

const MAX_MEDIA_BYTES = 50 * 1024 * 1024;
const THREADS_HOSTS = new Set(['threads.net', 'www.threads.net', 'threads.com', 'www.threads.com']);

function extractThreadsUrl(value = '') {
  const match = String(value).match(/https?:\/\/[^\s]+/i);
  if (!match) return null;

  const candidate = match[0].replace(/[)\]}>,]+$/, '');
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' || !THREADS_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed.toString();
  } catch (_) {
    return null;
  }
}

function getApiEndpoint() {
  const configured = process.env.THREADS_API_ENDPOINT;
  if (!configured) return null;

  try {
    const endpoint = new URL(configured);
    if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password) return null;
    return endpoint.toString();
  } catch (_) {
    return null;
  }
}

function parseThreadsResult(payload) {
  const result = payload?.data || payload?.result || payload;
  const media = Array.isArray(result?.media) ? result.media[0] : null;
  const mediaUrl = typeof media === 'string' ? media : media?.url;
  if (typeof mediaUrl !== 'string') throw new Error('The provider returned no video.');

  let parsedMediaUrl;
  try {
    parsedMediaUrl = new URL(mediaUrl);
  } catch (_) {
    throw new Error('The provider returned an invalid video URL.');
  }
  if (parsedMediaUrl.protocol !== 'https:') throw new Error('The provider returned an insecure video URL.');

  const description = String(result?.description || result?.title || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 600);
  return { mediaUrl: parsedMediaUrl.toString(), description };
}

module.exports = {
  commands: ['thread', 'threads', 'threaddl'],

  async run(ctx) {
    const { socket, from, msg, args, prefix = '.', footer } = ctx;
    const input = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
    const url = extractThreadsUrl(input);

    if (!url) {
      await socket.sendMessage(from, {
        text: redDragon('THREADS DOWNLOADER', [
          `Usage: ${prefix}threads <public Threads post URL>`,
          'Use a secure threads.net or threads.com link.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    const endpoint = getApiEndpoint();
    if (!endpoint) {
      await socket.sendMessage(from, {
        text: redDragon('THREADS DOWNLOADER', [
          'The downloader is not configured.',
          'Set THREADS_API_ENDPOINT to an HTTPS API endpoint that returns data.description and data.media[0].url.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      if (msg?.key) await socket.sendMessage(from, { react: { text: '📥', key: msg.key } });

      const apiResponse = await axios.get(endpoint, {
        params: { url },
        timeout: 25000,
        maxRedirects: 3,
        headers: { Accept: 'application/json', 'User-Agent': 'RedDragonBot/1.0' }
      });
      const { mediaUrl, description } = parseThreadsResult(apiResponse.data);
      const mediaResponse = await axios.get(mediaUrl, {
        responseType: 'arraybuffer',
        timeout: 60000,
        maxRedirects: 0,
        maxContentLength: MAX_MEDIA_BYTES,
        maxBodyLength: MAX_MEDIA_BYTES,
        headers: { Accept: 'video/*,application/octet-stream', 'User-Agent': 'RedDragonBot/1.0' }
      });

      const video = Buffer.from(mediaResponse.data || []);
      const contentType = String(mediaResponse.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (!video.length) throw new Error('The provider returned an empty video.');
      if (video.length > MAX_MEDIA_BYTES) throw new Error('The video exceeds the 50 MB size limit.');
      if (contentType.includes('text/html') || contentType.includes('application/json')) {
        throw new Error('The provider returned an error page instead of a video.');
      }

      const captionLines = [];
      if (description) captionLines.push(description);
      captionLines.push(`Original post: ${url}`);
      const caption = redDragon('THREADS DOWNLOAD', captionLines, footer);

      try {
        await socket.sendMessage(from, {
          video,
          mimetype: contentType.startsWith('video/') ? contentType : 'video/mp4',
          caption
        }, { quoted: msg });
      } catch (videoError) {
        console.warn('Threads video upload failed; sending as an MP4 document:', videoError.message);
        await socket.sendMessage(from, {
          document: video,
          mimetype: 'video/mp4',
          fileName: 'threads-video.mp4',
          caption
        }, { quoted: msg });
      }
    } catch (error) {
      console.error('Threads downloader error:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('THREADS DOWNLOAD FAILED', [
          'The configured provider could not return a usable public video. Try another post or check the provider configuration.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
