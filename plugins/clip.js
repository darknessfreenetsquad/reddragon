'use strict';

const axios = require('axios');
const { redDragon, cleanFileName } = require('../lib/response-style');

const API_URL = 'https://api-abztech.apps.mistral.run/search/vlipsy';
const TIMEOUT = 25000;
const MAX_BYTES = 50 * 1024 * 1024;

function validHttpsUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
}

function pickVideoUrl(clip) {
  const media = clip?.media || {};
  return validHttpsUrl(media.video_hd) || validHttpsUrl(media.video) ||
    validHttpsUrl(clip?.video_hd) || validHttpsUrl(clip?.video);
}

async function downloadClip(url) {
  const response = await axios.get(url, {
    responseType: 'arraybuffer',
    timeout: 60000,
    maxContentLength: MAX_BYTES,
    maxBodyLength: MAX_BYTES,
    headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'video/*,application/octet-stream' }
  });
  const buffer = Buffer.from(response.data || []);
  const mime = String(response.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (!buffer.length) throw new Error('The clip provider returned an empty file.');
  if (buffer.length > MAX_BYTES) throw new Error('Clip is larger than the 50 MB limit.');
  if (mime.includes('text/html') || mime.includes('application/json')) {
    throw new Error('The provider returned an error page instead of a video.');
  }
  return buffer;
}

module.exports = {
  commands: ['clip', 'vlipsy'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const query = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
    if (!query) {
      await socket.sendMessage(from, {
        text: redDragon('VIDEO CLIPS', ['Usage: .clip <search words>', 'Example: .clip funny reaction'], footer)
      }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, { react: { text: '🎬', key: msg.key } });
    try {
      const { data } = await axios.get(API_URL, {
        params: { q: query },
        timeout: TIMEOUT,
        headers: { Accept: 'application/json', 'User-Agent': 'RedDragon WhatsApp Bot' }
      });
      if (data?.status === false) throw new Error(data.message || 'Clip search provider rejected the request.');
      const results = Array.isArray(data?.results) ? data.results : [];
      if (!results.length) throw new Error('No clips found for that search.');

      const clip = results.find(item => pickVideoUrl(item));
      if (!clip) throw new Error('Search results contained no usable video link.');
      const videoUrl = pickVideoUrl(clip);
      const buffer = await downloadClip(videoUrl);
      const title = cleanFileName(String(clip.title || 'RedDragon clip')).slice(0, 90) || 'RedDragon clip';

      await socket.sendMessage(from, {
        video: buffer,
        mimetype: 'video/mp4',
        fileName: title + '.mp4',
        caption: redDragon('CLIP DOWNLOADED', [
          'Title: ' + String(clip.title || 'Vlipsy clip').replace(/[\\r\\n]+/g, ' ').slice(0, 140),
          'Search: ' + query.slice(0, 120),
          'Size: ' + (buffer.length / (1024 * 1024)).toFixed(2) + ' MB'
        ], footer)
      }, { quoted: msg });
      await socket.sendMessage(from, { react: { text: '✅', key: msg.key } });
    } catch (error) {
      console.error('[CLIP] Download failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('CLIP FAILED', [error.message || 'The clip service is unavailable.'], footer)
      }, { quoted: msg });
    }
  }
};

module.exports.downloadClip = downloadClip;
