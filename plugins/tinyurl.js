'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['tinyurl', 'short', 'acortar', 'corto'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const input = args?.[0];
    if (!input || !/^https?:\/\//i.test(input)) {
      await socket.sendMessage(from, { text: redDragon('LINK SHORTENER', ['Usage: .tinyurl <https://long-link>'], footer) }, { quoted: msg });
      return;
    }
    try {
      const response = await axios.get('https://tinyurl.com/api-create.php', { params: { url: input }, timeout: 20000, responseType: 'text' });
      const shortened = String(response.data || '').trim();
      if (!/^https?:\/\/tinyurl\.com\//i.test(shortened)) throw new Error('Shortener did not return a valid TinyURL.');
      await socket.sendMessage(from, { text: redDragon('SHORT LINK CREATED', ['Original: ' + input, 'Short: ' + shortened], footer) }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('SHORTENER FAILED', [error.message], footer) }, { quoted: msg });
    }
  }
};
