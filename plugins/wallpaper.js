'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['wallpaper', 'wp'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const query = args.join(' ').trim();
    if (!query) {
      await socket.sendMessage(from, { text: redDragon('WALLPAPER SEARCH', ['Usage: .wallpaper <search>', 'Example: .wallpaper Gojo 4K'], footer) }, { quoted: msg });
      return;
    }
    try {
      const { data } = await axios.get('https://commons.wikimedia.org/w/api.php', {
        params: {
          action: 'query', generator: 'search', gsrsearch: query + ' filetype:bitmap',
          gsrnamespace: 6, gsrlimit: 20, prop: 'imageinfo', iiprop: 'url',
          iiurlwidth: 1600, format: 'json', origin: '*'
        },
        timeout: 20000,
        headers: { 'User-Agent': 'RED-XMD/1.0 (wallpaper search)' }
      });
      const pages = Object.values(data?.query?.pages || {});
      const image = pages.find(page => page.imageinfo?.[0]?.thumburl || page.imageinfo?.[0]?.url);
      const url = image?.imageinfo?.[0]?.thumburl || image?.imageinfo?.[0]?.url;
      if (!url) throw new Error('No wallpaper images found. Try another search.');
      await socket.sendMessage(from, {
        image: { url },
        caption: redDragon('WALLPAPER', [
          image.title?.replace(/^File:/, '') || query,
          'Source: Wikimedia Commons'
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('WALLPAPER ERROR', [error.message || 'Wallpaper search failed.'], footer) }, { quoted: msg });
    }
  }
};