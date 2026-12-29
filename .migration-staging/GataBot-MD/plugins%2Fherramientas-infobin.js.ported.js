'use strict';

const axios = require('axios');
const { redDragon } = require('../../lib/response-style');

module.exports = {
  commands: ['bininfo', 'infobin'],
  async run(ctx) {
    const { socket, from, msg, args, footer, prefix = '.' } = ctx;
    const bin = String(args?.[0] || '').trim();

    if (!/^\d{6}$/.test(bin)) {
      await socket.sendMessage(from, {
        text: redDragon('BIN LOOKUP', [
          `Usage: ${prefix}bininfo <6-digit BIN>`,
          `Example: ${prefix}bininfo 457173`,
          'Enter only the first six digits; do not send a full card number.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const response = await axios.get(
        `https://bins.antipublic.cc/bins/${bin}`,
        { timeout: 10000 }
      );
      const data = response.data;
      if (!data || typeof data !== 'object' || Array.isArray(data) || !data.bin) {
        throw new Error('The lookup provider returned no BIN details.');
      }

      const currencies = Array.isArray(data.country_currencies)
        ? data.country_currencies.filter(Boolean).join(', ')
        : '';
      const details = [
        `BIN: ${String(data.bin)}`,
        `Card: ${[data.type, data.brand, data.level].filter(Boolean).join(' / ') || 'Not listed'}`,
        `Bank: ${data.bank || 'Not listed'}`,
        `Country: ${[data.country_name, data.country_flag, currencies].filter(Boolean).join(' ') || data.country || 'Not listed'}`
      ];

      await socket.sendMessage(from, {
        text: redDragon('BIN INFORMATION', details, footer)
      }, { quoted: msg });
    } catch (error) {
      const detail = error.response?.status === 404
        ? 'No details were found for that BIN.'
        : error.response?.status
          ? `The BIN provider returned HTTP ${error.response.status}.`
          : error.code === 'ECONNABORTED'
            ? 'The BIN provider timed out. Please try again later.'
            : 'Could not retrieve BIN details. Please try again later.';

      await socket.sendMessage(from, {
        text: redDragon('BIN LOOKUP ERROR', [
          detail,
          `Example: ${prefix}bininfo 457173`
        ], footer)
      }, { quoted: msg });
    }
  }
};
