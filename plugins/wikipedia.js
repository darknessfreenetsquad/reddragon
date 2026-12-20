'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['wikipedia', 'wiki'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const topic = args.join(' ').trim();
    if (!topic) {
      await socket.sendMessage(from, { text: redDragon('WIKIPEDIA', ['Usage: .wikipedia <topic>', 'Example: .wikipedia Nelson Mandela'], footer) }, { quoted: msg });
      return;
    }
    try {
      const { data } = await axios.get('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(topic), {
        timeout: 15000,
        headers: { 'User-Agent': 'RED-XMD/1.0 (Wikipedia lookup)' }
      });
      if (!data || data.type === 'disambiguation' || !data.extract) {
        throw new Error('No clear article summary found. Try a more specific topic.');
      }
      const lines = [
        data.title || topic,
        '',
        String(data.extract).slice(0, 3500),
        '',
        data.content_urls?.desktop?.page || ('https://en.wikipedia.org/wiki/' + encodeURIComponent(data.title || topic)),
        'Source: Wikipedia'
      ];
      await socket.sendMessage(from, { text: redDragon('WIKIPEDIA SEARCH', lines, footer) }, { quoted: msg });
    } catch (error) {
      const detail = error.response?.status === 404 ? 'No Wikipedia article found for that topic.' : (error.message || 'Please try again.');
      await socket.sendMessage(from, { text: redDragon('WIKIPEDIA ERROR', [detail], footer) }, { quoted: msg });
    }
  }
};