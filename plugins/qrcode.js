'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['qrcode', 'qr'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const value = args.join(' ').trim();
    if (!value) {
      await socket.sendMessage(from, { text: redDragon('QR CODE', ['Usage: .qrcode <text>', 'Example: .qrcode https://reddragonrsa.com'], footer) }, { quoted: msg });
      return;
    }
    if (value.length > 1500) {
      await socket.sendMessage(from, { text: redDragon('QR CODE', ['Text is too long. Keep it under 1500 characters.'], footer) }, { quoted: msg });
      return;
    }
    try {
      const response = await axios.get('https://api.qrserver.com/v1/create-qr-code/', {
        params: { size: '600x600', data: value, format: 'png' },
        responseType: 'arraybuffer', timeout: 20000,
        maxContentLength: 2 * 1024 * 1024
      });
      await socket.sendMessage(from, {
        image: Buffer.from(response.data),
        mimetype: 'image/png',
        caption: redDragon('QR CODE GENERATED', ['Content: ' + value.slice(0, 500)], footer)
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('QR CODE ERROR', [error.message || 'QR generation failed.'], footer) }, { quoted: msg });
    }
  }
};