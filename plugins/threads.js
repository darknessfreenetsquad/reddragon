'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');
const { validateMediaResponse } = require('./social-downloaders');

const ENDPOINTS = [
  'https://api.siputzx.my.id/api/d/threads?url=',
  'https://api.neastooid.xyz/api/downloader/threads?url=',
  'https://bk9.fun/download/threads?url='
];

function findMedia(value, depth = 0) {
  if (!value || depth > 8) return null;
  if (Array.isArray(value)) {
    for (const item of value) { const found = findMedia(item, depth + 1); if (found) return found; }
    return null;
  }
  if (typeof value !== 'object') return null;
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === 'string' && /^https?:\/\//i.test(item) && /(url|video|download|media|image)/i.test(key)) return { url: item, type: /image|photo|thumbnail/i.test(key) ? 'image' : 'video' };
  }
  for (const item of Object.values(value)) { const found = findMedia(item, depth + 1); if (found) return found; }
  return null;
}

module.exports = {
  commands: ['threads', 'thread', 'threaddl'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const url = args?.[0];
    if (!url || !/^https?:\/\/(?:www\.)?(?:threads\.net|threads\.com)\//i.test(url)) {
      await socket.sendMessage(from, { text: redDragon('THREADS DOWNLOADER', ['Usage: .threads <Threads post URL>'], footer) }, { quoted: msg });
      return;
    }
    await socket.sendMessage(from, { react: { text: '📥', key: msg.key } });
    let lastError;
    for (const endpoint of ENDPOINTS) {
      try {
        const { data } = await axios.get(endpoint + encodeURIComponent(url), { timeout: 25000, headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' } });
        const media = findMedia(data);
        if (!media) throw new Error('Provider returned no media URL.');
        const response = await axios.get(media.url, { responseType: 'arraybuffer', timeout: 60000, maxContentLength: 50 * 1024 * 1024, maxBodyLength: 50 * 1024 * 1024, headers: { 'User-Agent': 'Mozilla/5.0' } });
        const { buffer, mime } = validateMediaResponse(response);
        const isImage = media.type === 'image' || mime.startsWith('image/');
        await socket.sendMessage(from, isImage
          ? { image: buffer, caption: redDragon('THREADS DOWNLOAD', ['Download complete.'], footer) }
          : { video: buffer, mimetype: mime || 'video/mp4', caption: redDragon('THREADS DOWNLOAD', ['Download complete.'], footer) }, { quoted: msg });
        return;
      } catch (error) { lastError = error; }
    }
    await socket.sendMessage(from, { text: redDragon('THREADS DOWNLOAD FAILED', [lastError?.message || 'All providers failed. The post may be private.'], footer) }, { quoted: msg });
  }
};
