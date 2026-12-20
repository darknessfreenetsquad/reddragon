'use strict';

const sharp = require('sharp');
const { redDragon } = require('../lib/response-style');
const { readMedia } = require('./converter');

module.exports = {
  commands: ['cekresolution', 'cekreso', 'qualityimg', 'calidadimg'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    try {
      const media = await readMedia(msg);
      if (!media.mime.startsWith('image/')) throw new Error('Reply to an image to check its resolution.');
      const metadata = await sharp(media.buffer, { limitInputPixels: 40000000 }).metadata();
      if (!metadata.width || !metadata.height) throw new Error('Could not read image dimensions.');
      const ratio = (metadata.width / metadata.height).toFixed(3);
      await socket.sendMessage(from, { text: redDragon('IMAGE RESOLUTION', [
        'Width: ' + metadata.width + ' px',
        'Height: ' + metadata.height + ' px',
        'Dimensions: ' + metadata.width + ' × ' + metadata.height,
        'Aspect ratio: ' + ratio + (metadata.format ? '\nFormat: ' + metadata.format.toUpperCase() : '')
      ], footer) }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('RESOLUTION CHECK FAILED', [error.message], footer) }, { quoted: msg });
    }
  }
};
