'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

const ENDPOINTS = [
  query => ({ url: 'https://api.dorratz.com/v2/pinterest', params: { q: query } }),
  query => ({ url: 'https://api.siputzx.my.id/api/s/pinterest', params: { query } })
];

function pickImage(data) {
  const list = Array.isArray(data) ? data : data?.data || data?.result || data?.results || [];
  if (!Array.isArray(list)) return null;
  for (const item of list) {
    const url = item?.hd || item?.image || item?.images_url || item?.url || item?.image_url;
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) return { url, title: item.title || item.fullname || item.name || '' };
  }
  return null;
}

module.exports = {
  commands: ['pinterest', 'pin'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const query = args.join(' ').trim();
    if (!query) {
      await socket.sendMessage(from, { text: redDragon('PINTEREST SEARCH', ['Usage: .pinterest <search>', 'Example: .pinterest anime wallpaper'], footer) }, { quoted: msg });
      return;
    }
    let lastError;
    for (const build of ENDPOINTS) {
      try {
        const request = build(query);
        const { data } = await axios.get(request.url, {
          params: request.params, timeout: 20000,
          headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' }
        });
        const image = pickImage(data);
        if (!image) throw new Error('No image result from this provider.');
        await socket.sendMessage(from, {
          image: { url: image.url },
          caption: redDragon('PINTEREST RESULT', [
            image.title || query,
            'Search: ' + query.slice(0, 160)
          ], footer)
        }, { quoted: msg });
        return;
      } catch (error) {
        lastError = error;
      }
    }
    await socket.sendMessage(from, { text: redDragon('PINTEREST ERROR', [lastError?.message || 'Pinterest search is unavailable.'], footer) }, { quoted: msg });
  }
};