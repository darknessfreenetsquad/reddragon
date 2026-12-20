'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['lyricsgoogle', 'googlelyrics'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const query = args.join(' ').trim();
    if (!query) {
      await socket.sendMessage(from, { text: redDragon('LYRICS SEARCH', ['Usage: .lyricsgoogle <song title and artist>'], footer) }, { quoted: msg });
      return;
    }
    try {
      const { data } = await axios.get('https://lrclib.net/api/search', {
        params: { q: query }, timeout: 15000,
        headers: { 'User-Agent': 'RED-XMD/1.0 (lyrics search)' }
      });
      const match = (Array.isArray(data) ? data : []).find(item => item.plainLyrics || item.syncedLyrics);
      if (!match) throw new Error('No lyrics were found for that search.');
      const lyrics = String(match.plainLyrics || match.syncedLyrics || '').slice(0, 5000);
      await socket.sendMessage(from, { text: redDragon('SONG LYRICS', [
        'Title: ' + (match.trackName || query),
        'Artist: ' + (match.artistName || 'Unknown'),
        'Album: ' + (match.albumName || 'Unknown'),
        '',
        lyrics,
        '',
        'Source: https://lrclib.net/'
      ], footer) }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('LYRICS SEARCH FAILED', [error.message], footer) }, { quoted: msg });
    }
  }
};
