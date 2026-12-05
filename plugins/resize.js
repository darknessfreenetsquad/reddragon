'use strict';

const sharp = require('sharp');
const { redDragon, cleanFileName } = require('../lib/response-style');
const { readMedia } = require('./converter');

const MAX_DIMENSION = 4096;

module.exports = {
  commands: ['resize', 'imgresize', 'resizeimg'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const width = Number(args?.[0]);
    const height = Number(args?.[1]);

    if (!Number.isInteger(width) || !Number.isInteger(height) ||
        width < 1 || height < 1 || width > MAX_DIMENSION || height > MAX_DIMENSION) {
      await socket.sendMessage(from, {
        text: redDragon('IMAGE RESIZER', [
          'Reply to an image with: .resize <width> <height>',
          'Example: .resize 1920 1080',
          'Dimensions must be between 1 and 4096 pixels.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, { react: { text: '🖼️', key: msg.key } });
    try {
      const media = await readMedia(msg);
      if (!media.mime.startsWith('image/')) throw new Error('Reply to an image, not a video or document.');
      const output = await sharp(media.buffer, { limitInputPixels: 40000000 })
        .rotate()
        .resize(width, height, {
          fit: 'inside',
          withoutEnlargement: false,
          background: { r: 0, g: 0, b: 0, alpha: 0 }
        })
        .png()
        .toBuffer();

      await socket.sendMessage(from, {
        image: output,
        mimetype: 'image/png',
        fileName: cleanFileName('RedDragon-resized.png'),
        caption: redDragon('IMAGE RESIZED', [
          'Requested size: ' + width + ' × ' + height,
          'Output: PNG'
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[RESIZE] Failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('RESIZE FAILED', [error.message || 'Could not resize this image.'], footer)
      }, { quoted: msg });
    }
  }
};
