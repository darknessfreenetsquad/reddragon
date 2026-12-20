'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['spotifysearch'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const query = args.join(' ').trim();
    if (!query) {
      await socket.sendMessage(from, { text: redDragon('SPOTIFY SEARCH', ['Usage: .spotifysearch <song, artist or album>'], footer) }, { quoted: msg });
      return;
    }
    try {
      // Public iTunes catalogue search supplies metadata without Spotify credentials.
      const { data } = await axios.get('https://itunes.apple.com/search', {
        params: { term: query, entity: 'song', limit: 5 }, timeout: 15000
      });
      const tracks = (data?.results || []).slice(0, 5);
      if (!tracks.length) throw new Error('No matching tracks were found.');
      const lines = tracks.map((track, index) => [
        (index + 1) + '. ' + (track.trackName || 'Unknown title'),
        'Artist: ' + (track.artistName || 'Unknown'),
        'Album: ' + (track.collectionName || 'Unknown'),
        'Preview: ' + (track.previewUrl || 'Not available'),
        'Spotify: https://open.spotify.com/search/' + encodeURIComponent((track.trackName || '') + ' ' + (track.artistName || ''))
      ].join('\n'));
      await socket.sendMessage(from, { text: redDragon('SPOTIFY SEARCH RESULTS', [
        'Search matches from the public music catalogue:',
        ...lines
      ], footer) }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('SPOTIFY SEARCH FAILED', [error.message], footer) }, { quoted: msg });
    }
  }
};
