'use strict';

const QRCode = require('qrcode');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['qr', 'qrcode'],
  async run(ctx) {
    const { socket, from, msg, args, footer = '' } = ctx;
    const text = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();

    if (!text) {
      await socket.sendMessage(from, {
        text: redDragon('QR CODE', [
          'Provide text to convert into a QR code.',
          `Usage: ${ctx.prefix || '.'}qr <text>`
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      // Preserve the source plugin's input cap and QR rendering scale.
      const png = await QRCode.toBuffer(text.slice(0, 2048), {
        type: 'png',
        scale: 8
      });
      await socket.sendMessage(from, {
        image: png,
        mimetype: 'image/png',
        caption: redDragon('QR CODE', ['Your QR code is ready.'], footer)
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('QR CODE ERROR', [
          'Could not generate a QR code for that text.',
          error?.message || 'Please try again with different text.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
