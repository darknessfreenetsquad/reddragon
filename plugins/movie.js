'use strict';

const dfsApi = require('../lib/dfs-api');
const { redDragon } = require('../lib/response-style');

function clean(value, max = 180) {
  return String(value || '').replace(/[\\r\\n]+/g, ' ').trim().slice(0, max);
}
function formatResults(results) {
  return (results || []).slice(0, 5).map((movie, index) => {
    const year = String(movie.releaseDate || movie.release_date || '').slice(0, 4) || 'N/A';
    const rating = Number.isFinite(Number(movie.rating ?? movie.vote_average)) ? Number(movie.rating ?? movie.vote_average).toFixed(1) : 'N/A';
    const overview = clean(movie.overview, 160) || 'No overview available.';
    const id = movie.id || movie.tmdbId;
    const url = movie.url || (id ? 'https://www.themoviedb.org/movie/' + id : '');
    return (index + 1) + '. *' + clean(movie.title || movie.name, 80) + '* (' + year + ')\\n⭐ ' + rating + '/10\\n' + overview + (url ? '\\n🔗 ' + url : '');
  }).join('\\n\\n');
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
      const results = Array.isArray(payload.results) ? payload.results : Array.isArray(payload.data?.results) ? payload.data.results : [];
      const lines = results.length
        ? [formatResults(results), 'Page ' + (payload.page || 1) + ' of ' + (payload.totalPages || payload.total_pages || 1), 'Official TMDB listings. Direct movie-file downloads are not provided.']
        : ['No movie results returned.'];
      await socket.sendMessage(from, { text: redDragon(query ? 'DFS MOVIE SEARCH' : 'TRENDING MOVIES', lines, footer) }, { quoted: msg });
    } catch (error) {
      console.error('[MOVIE] DFS request failed:', error.message);
      await socket.sendMessage(from, { text: redDragon('MOVIE BOX REQUEST FAILED', [clean(error.message), 'Check DFS_API_BASE_URL and the backend /api/v1/movies route.'], footer) }, { quoted: msg });
    }
  }
};
