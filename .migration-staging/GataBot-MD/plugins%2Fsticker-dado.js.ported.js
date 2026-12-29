'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

const DICE_STICKERS = [
  'https://tinyurl.com/gdd01',
  'https://tinyurl.com/gdd02',
  'https://tinyurl.com/gdd003',
  'https://tinyurl.com/gdd004',
  'https://tinyurl.com/gdd05',
  'https://tinyurl.com/gdd006'
];
const MAX_STICKER_BYTES = 2 * 1024 * 1024;

async function downloadSticker(url) {
  const response = await axios.get(url, {
    responseType: 'arraybuffer',
    timeout: 15000,
    maxRedirects: 3,
    maxContentLength: MAX_STICKER_BYTES,
    maxBodyLength: MAX_STICKER_BYTES,
    headers: {
      Accept: 'image/webp,application/octet-stream;q=0.9',
      'User-Agent': 'RedDragon WhatsApp Bot'
    }
  });

  const buffer = Buffer.from(response.data || []);
  const contentType = String(response.headers?.['content-type'] || '')
    .split(';')[0]
    .trim()
    .toLowerCase();

  if (!buffer.length || buffer.length > MAX_STICKER_BYTES) {
    throw new Error('The sticker provider returned an empty or oversized file.');
  }
  if (contentType && contentType !== 'image/webp' && contentType !== 'application/octet-stream') {
    throw new Error('The sticker provider did not return a WebP image.');
  }
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WEBP') {
    throw new Error('The sticker provider returned an invalid WebP file.');
  }

  return buffer;
}

module.exports = {
  commands: ['dado', 'dados', 'dadu'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    const url = DICE_STICKERS[Math.floor(Math.random() * DICE_STICKERS.length)];

    await socket.sendMessage(from, {
      text: redDragon('DICE STICKER', ['Please wait while your dice sticker is prepared.'], footer)
    }, { quoted: msg });

    try {
      const sticker = await downloadSticker(url);
      await socket.sendMessage(from, { sticker }, { quoted: msg });
    } catch (error) {
      console.error('[DICE STICKER] Failed to retrieve sticker:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('DICE STICKER FAILED', [
          error.message || 'The sticker provider is unavailable. Please try again later.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
