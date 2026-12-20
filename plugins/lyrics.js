'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['lyrics'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const query = args.join(' ').trim();
    if (!query) {
      await socket.sendMessage(from, { text: redDragon('LYRICS', ['Usage: .lyrics <song>', 'Example: .lyrics song title artist'], footer) }, { quoted: msg });
      return;
    }
    try {
      const { data } = await axios.get('https://lrclib.net/api/search', {
        params: { q: query }, timeout: 15000,
        headers: { 'User-Agent': 'RED-XMD/1.0 (lyrics search)' }
      });
      const match = (Array.isArray(data) ? data : []).find(item => item.plainLyrics || item.syncedLyrics);
      if (!match) throw new Error('No lyrics were found. Try adding the artist name.');
      const lyrics = String(match.plainLyrics || match.syncedLyrics || '').slice(0, 4500);
      await socket.sendMessage(from, { text: redDragon('SONG LYRICS', [
        'Title: ' + (match.trackName || query),
        'Artist: ' + (match.artistName || 'Unknown'),
        '',
        lyrics,
        '',
        'Source: LRCLIB'
      ], footer) }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('LYRICS ERROR', [error.message || 'Lyrics search failed.'], footer) }, { quoted: msg });
    }
  }
};