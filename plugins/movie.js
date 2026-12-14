'use strict';

const dfsApi = require('../lib/dfs-api');
const { redDragon } = require('../lib/response-style');

function cleanText(value, max = 180) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function formatResults(results) {
  return (results || []).slice(0, 5).map((movie, index) => {
    const year = movie.releaseDate ? String(movie.releaseDate).slice(0, 4) : 'N/A';
    const rating = Number.isFinite(Number(movie.rating)) ? Number(movie.rating).toFixed(1) : 'N/A';
    const overview = cleanText(movie.overview, 160) || 'No overview available.';
    return `${index + 1}. *${cleanText(movie.title, 80)}* (${year})\n⭐ ${rating}/10\n${overview}\n🔗 https://www.themoviedb.org/movie/${movie.id}`;
  }).join('\n\n');
}

module.exports = {
  commands: ['movie', 'movies'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const query = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
    try {
      await socket.sendMessage(from, { react: { text: '🎬', key: msg.key } }).catch(() => {});
      const payload = query
        ? await dfsApi.get('/api/v1/movies', { q: query, action: 'search', page: 1 })
        : await dfsApi.get('/api/v1/movies', { action: 'trending', page: 1 });
      const results = Array.isArray(payload.results) ? payload.results : [];
      const heading = query ? 'MOVIE SEARCH' : 'TRENDING MOVIES THIS WEEK';
      const lines = results.length
        ? [formatResults(results), `Page ${payload.page || 1} of ${payload.totalPages || 0}`]
        : ['No movie results were returned.'];
      await socket.sendMessage(from, {
        text: redDragon(heading, lines, footer)
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('MOVIE BOX UNAVAILABLE', [error.message], footer)
      }, { quoted: msg });
    }
  }
};
