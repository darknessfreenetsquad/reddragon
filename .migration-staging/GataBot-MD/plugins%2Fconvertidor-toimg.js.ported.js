'use strict';

const sharp = require('sharp');
const { readMedia } = require('./converter');
const { redDragon } = require('../lib/response-style');

const MAX_INPUT_PIXELS = 40000000;

module.exports = {
  // `img` is already used by the image-search plugin; use `img2` to avoid a loader collision.
  commands: ['toimg', 'img2', 'jpg'],

  async run(ctx) {
    const { socket, from, msg, prefix = '.', footer } = ctx;

    try {
      // The shared reader accepts the current message or a replied-to message and limits downloads.
      const media = await readMedia(msg);
      if (media.type !== 'stickerMessage') {
        throw new Error(`Reply to a sticker, then use ${prefix}toimg.`);
      }

      // Sharp decodes WebP to PNG; for animated stickers, the first frame is used.
      const png = await sharp(media.buffer, { limitInputPixels: MAX_INPUT_PIXELS })
        .png()
        .toBuffer();
      if (!png.length) throw new Error('The sticker could not be converted to an image.');

      await socket.sendMessage(from, {
        image: png,
        mimetype: 'image/png',
        caption: redDragon('STICKER TO IMAGE', ['Converted sticker to PNG.'], footer)
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('STICKER CONVERSION FAILED', [error.message || 'Unable to convert this sticker.'], footer)
      }, { quoted: msg });
    }
  }
};
