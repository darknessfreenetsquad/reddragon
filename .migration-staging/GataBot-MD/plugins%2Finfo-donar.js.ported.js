'use strict';

const { redDragon } = require('../lib/response-style');

const DONATION_URL = 'https://paypal.me/OficialGD';

module.exports = {
  commands: ['donate', 'donasi', 'donar', 'apoyar', 'paypal', 'donating'],

  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    const text = redDragon('SUPPORT REDDRAGON', [
      'Thank you for supporting the work behind this bot. Your donation helps make it possible to keep improving and sharing it.',
      '',
      `PayPal: ${DONATION_URL}`
    ], footer);

    await socket.sendMessage(from, { text }, { quoted: msg });
  }
};
