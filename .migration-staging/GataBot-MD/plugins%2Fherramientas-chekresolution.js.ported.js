'use strict';

const sharp = require('sharp');
const { redDragon } = require('../lib/response-style');
const { readMedia, uploadToUrl } = require('./converter');

module.exports = {
  commands: ['cekreso', 'cekresolution', 'calidadimg', 'qualityimg'],

  async run(ctx) {
    const { socket, from, msg, footer } = ctx;

    try {
      const media = await readMedia(msg);
      if (!media.mime.startsWith('image/')) {
        throw new Error('Reply to an image or send one with this command.');
      }

      const metadata = await sharp(media.buffer).metadata();
      if (!metadata.width || !metadata.height) {
        throw new Error('Could not determine the image dimensions.');
      }

      // The original command returns a link. Keep that behavior through the
      // target project's configured public media uploader; this uploads the
      // image to a third-party host when the command is used.
      const link = await uploadToUrl(media);
      await socket.sendMessage(from, {
        text: redDragon('IMAGE RESOLUTION', [
          `Resolution: ${metadata.width} × ${metadata.height}`,
          `Width: ${metadata.width}`,
          `Height: ${metadata.height}`,
          `Link: ${link}`
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('IMAGE RESOLUTION ERROR', [error.message || 'Unable to inspect this image.'], footer)
      }, { quoted: msg });
    }
  }
};
