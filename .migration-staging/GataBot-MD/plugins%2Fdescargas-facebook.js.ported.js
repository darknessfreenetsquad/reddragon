'use strict';

const axios = require('axios');
const { redDragon } = require('../../lib/response-style');

const PROVIDERS = [
  {
    name: 'Dorratz',
    url: 'https://api.dorratz.com/fbvideo',
    read: data => {
      const choices = Array.isArray(data) ? data : [];
      const valid = choices.filter(item => isHttpsUrl(item?.url));
      return valid.find(item => item.resolution === '1080p') ||
        valid.find(item => item.resolution === '720p (HD)') || valid[0] || null;
    }
  },
  {
    name: 'Agatz',
    url: 'https://api.agatz.xyz/api/facebook',
    read: data => {
      const videoUrl = data?.data?.hd || data?.data?.sd;
      return isHttpsUrl(videoUrl) ? { url: videoUrl, resolution: data?.data?.hd ? 'HD' : 'SD' } : null;
    }
  }
];

const API_TIMEOUT_MS = 25000;
const MEDIA_TIMEOUT_MS = 60000;
const MAX_MEDIA_BYTES = 50 * 1024 * 1024;

function isHttpsUrl(value) {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

function getFacebookUrl(input) {
  const match = String(input || '').match(/https?:\/\/[^\s]+/i);
  if (!match) return null;

  try {
    const parsed = new URL(match[0].replace(/[)\]},]+$/, ''));
    const host = parsed.hostname.toLowerCase();
    const isFacebook = host === 'facebook.com' || host.endsWith('.facebook.com') || host === 'fb.watch';
    return parsed.protocol === 'https:' && isFacebook ? parsed.href : null;
  } catch {
    return null;
  }
}

async function resolveVideo(url) {
  let lastError;
  for (const provider of PROVIDERS) {
    try {
      const response = await axios.get(provider.url, {
        params: { url },
        timeout: API_TIMEOUT_MS,
        headers: { Accept: 'application/json', 'User-Agent': 'RedDragon WhatsApp Bot' }
      });
      const selected = provider.read(response.data);
      if (selected) return { ...selected, provider: provider.name };
      lastError = new Error(`${provider.name} returned no usable video link.`);
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(lastError?.message || 'No provider returned a downloadable video.');
}

async function downloadVideo(url) {
  if (!isHttpsUrl(url)) throw new Error('The provider returned an invalid video link.');
  const response = await axios.get(url, {
    responseType: 'arraybuffer',
    timeout: MEDIA_TIMEOUT_MS,
    maxRedirects: 3,
    maxContentLength: MAX_MEDIA_BYTES,
    maxBodyLength: MAX_MEDIA_BYTES,
    headers: { Accept: 'video/*,application/octet-stream', 'User-Agent': 'Mozilla/5.0' }
  });

  const buffer = Buffer.from(response.data || []);
  const mime = String(response.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (!buffer.length) throw new Error('The provider returned an empty file.');
  if (buffer.length > MAX_MEDIA_BYTES) throw new Error('The video exceeds the 50 MB limit.');
  if (mime.includes('text/html') || mime.includes('application/json')) {
    throw new Error('The provider returned an error page instead of a video.');
  }
  return buffer;
}

module.exports = {
  // The original unnumbered aliases collide with the existing social downloader.
  commands: ['facebook3', 'fb3', 'facebookdl3', 'fbdl3'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const input = Array.isArray(args) ? args.join(' ') : String(args || '');
    const url = getFacebookUrl(input);

    if (!url) {
      await socket.sendMessage(from, {
        text: redDragon('FACEBOOK VIDEO DOWNLOADER', [
          'Send a valid HTTPS Facebook or fb.watch video link.',
          'Usage: .facebook3 <url>'
        ], footer)
      }, { quoted: msg });
      return;
    }

    if (msg?.key) await socket.sendMessage(from, { react: { text: '📥', key: msg.key } });
    try {
      const selected = await resolveVideo(url);
      const video = await downloadVideo(selected.url);
      await socket.sendMessage(from, {
        video,
        mimetype: 'video/mp4',
        fileName: 'facebook-video.mp4',
        caption: redDragon('FACEBOOK VIDEO', [
          'Download complete.',
          `Quality: ${selected.resolution || 'available'}`,
          `Provider: ${selected.provider}`
        ], footer)
      }, { quoted: msg });
      if (msg?.key) await socket.sendMessage(from, { react: { text: '✅', key: msg.key } });
    } catch (error) {
      console.error('[FACEBOOK3] Download failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('FACEBOOK DOWNLOAD FAILED', [
          error.message || 'The video service is unavailable.'
        ], footer)
      }, { quoted: msg });
      if (msg?.key) await socket.sendMessage(from, { react: { text: '❌', key: msg.key } });
    }
  }
};
