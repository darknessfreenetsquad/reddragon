'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['animeinfo'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const query = args.join(' ').trim();
    if (!query) {
      await socket.sendMessage(from, { text: redDragon('ANIME INFO', ['Usage: .animeinfo <anime name>'], footer) }, { quoted: msg });
      return;
    }
    try {
      const { data } = await axios.get('https://api.jikan.moe/v4/anime', {
        params: { q: query, limit: 1, sfw: true }, timeout: 20000,
        headers: { 'User-Agent': 'RED-XMD/1.0' }
      });
      const anime = data?.data?.[0];
      if (!anime) throw new Error('No anime was found for that search.');
      const lines = [
        'Title: ' + (anime.title_english || anime.title || 'Unknown'),
        'Japanese: ' + (anime.title_japanese || 'Unknown'),
        'Type: ' + (anime.type || 'Unknown'),
        'Episodes: ' + (anime.episodes ?? 'Unknown'),
        'Status: ' + (anime.status || 'Unknown'),
        'Score: ' + (anime.score ?? 'Not rated'),
        'Aired: ' + (anime.aired?.string || 'Unknown'),
        'Synopsis: ' + String(anime.synopsis || 'No synopsis available.').slice(0, 900),
        'More info: ' + (anime.url || '')
      ];
      const image = anime.images?.jpg?.large_image_url || anime.images?.jpg?.image_url;
      const message = { text: redDragon('ANIME INFORMATION', lines, footer) };
      if (image) message.image = { url: image };
      await socket.sendMessage(from, message, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('ANIME SEARCH FAILED', [error.message || 'Please try again later.'], footer) }, { quoted: msg });
    }
  }
};
