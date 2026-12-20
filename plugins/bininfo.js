'use strict';
const axios = require('axios');
const { redDragon } = require('../lib/response-style');
module.exports = {
  commands: ['bininfo', 'binlookup'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const bin = String(args?.[0] || '').trim();
    if (!/^\d{6}$/.test(bin)) {
      await socket.sendMessage(from, { text: redDragon('BIN LOOKUP', ['Usage: .bininfo <first 6 digits>', 'Example: .bininfo 457173', 'Use only the first 6 digits. Never send a full card number.'], footer) }, { quoted: msg });
      return;
    }
    try {
      const { data } = await axios.get('https://bins.antipublic.cc/bins/' + bin, { timeout: 12000, headers: { Accept: 'application/json', 'User-Agent': 'RED-XMD/1.0' } });
      if (!data || typeof data !== 'object' || data.error) throw new Error('No BIN information was found.');
      await socket.sendMessage(from, { text: redDragon('BIN INFORMATION', [
        'BIN: ' + bin, 'Brand: ' + (data.brand || data.scheme || 'Unknown'),
        'Type: ' + (data.type || 'Unknown'), 'Level: ' + (data.level || 'Unknown'),
        'Bank: ' + (data.bank || 'Unknown'),
        'Country: ' + [data.country_name || data.country || 'Unknown', data.country_flag || ''].filter(Boolean).join(' ')
      ], footer) }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('BIN LOOKUP FAILED', ['The lookup service is unavailable or no result was found.', 'Only the first 6 digits are accepted. Never share a full card number.'], footer) }, { quoted: msg });
    }
  }
};
