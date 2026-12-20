'use strict';
const sharp = require('sharp');
const { readMedia } = require('./converter');
const { redDragon } = require('../lib/response-style');
module.exports = {
  commands: ['toimg', 'sticker2img'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    try {
      const media = await readMedia(msg);
      if (media.type !== 'stickerMessage' && !media.mime.includes('webp')) throw new Error('Reply to a WhatsApp sticker to convert it into an image.');
      const png = await sharp(media.buffer, { animated: false }).rotate().png().toBuffer();
      if (png.length > 15 * 1024 * 1024) throw new Error('The converted image is too large to send.');
      await socket.sendMessage(from, { image: png, mimetype: 'image/png', fileName: 'RedDragon-Sticker.png', caption: redDragon('STICKER TO IMAGE', ['Converted successfully.', 'Format: PNG'], footer) }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('TO IMAGE ERROR', [error.message], footer) }, { quoted: msg });
    }
  }
};
