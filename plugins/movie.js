'use strict';

const dfsApi = require('../lib/dfs-api');
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_QUEUE = 20;
const MAX_CONCURRENT = 2;
const cache = new Map();
const pending = new Map();
const queue = [];
let active = 0;

function cacheKey(query) { return String(query || '').trim().toLowerCase(); }
function cleanText(value, max = 220) { return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max); }

function formatResults(results) {
  return results.slice(0, 5).map((movie, index) => {
    const year = movie.releaseDate ? movie.releaseDate.slice(0, 4) : 'N/A';
    const rating = Number.isFinite(movie.rating) ? movie.rating.toFixed(1) : 'N/A';
    const overview = cleanText(movie.overview, 180) || 'No overview available.';
    const path = movie.mediaType === 'tv' ? 'tv' : 'movie';
    return `${index + 1}. *${cleanText(movie.title, 80)}* (${year})\n⭐ ${rating}/10\n${overview}\n🔗 https://www.themoviedb.org/${path}/${movie.id}`;
  }).join('\n\n');
}

async function searchMovies(query) {
  const { data } = await dfsApi.get('/api/v1/movies', { action: 'search', type: 'movie', q: query }, { protectedRoute: false });
  return Array.isArray(data.results) ? data.results : [];
}

async function runJob(job) {
  const { socket, from, msg, query } = job;
  try {
    let entry = cache.get(cacheKey(query));
    if (!entry || entry.expiresAt <= Date.now()) {
      entry = { value: await searchMovies(query), expiresAt: Date.now() + CACHE_TTL_MS };
      cache.set(cacheKey(query), entry);
    }
    const body = entry.value.length
      ? ['Official movie search results:', formatResults(entry.value), 'Direct movie-file downloads are not provided. Use the official title pages above.']
      : [`No movie results found for: ${query}`];
    await socket.sendMessage(from, { text: body.join('\n\n') }, { quoted: msg });
  } catch (error) {
    console.error('movie search error:', error.stack || error);
    await socket.sendMessage(from, { text: `Movie search failed: ${cleanText(error.message, 180)}\nTry again in a moment.` }, { quoted: msg }).catch(() => {});
  }
}

function pump() {
  while (active < MAX_CONCURRENT && queue.length) {
    const job = queue.shift();
    active += 1;
    runJob(job).catch(error => console.error('movie queue error:', error.stack || error)).finally(() => { active -= 1; pending.delete(job.key); pump(); });
  }
}
function enqueue(job) {
  if (queue.length >= MAX_QUEUE) return false;
  queue.push(job); pending.set(job.key, true); pump(); return true;
}

module.exports = {
  commands: ['movie', 'movies'],
  CACHE_TTL_MS, MAX_CONCURRENT, MAX_QUEUE, searchMovies,
  async run(ctx) {
    const { socket, from, msg, args } = ctx;
    const query = args.join(' ').trim();
    if (!query) {
      await socket.sendMessage(from, { text: 'Movie Search\nUsage: .movie <title>\nTMDB credentials are configured on the DFS API server.' }, { quoted: msg });
      return;
    }
    const key = `${from}:${cacheKey(query)}`;
    if (pending.has(key)) { await socket.sendMessage(from, { text: 'That movie search is already queued.' }, { quoted: msg }); return; }
    if (!enqueue({ key, socket, from, msg, query })) { await socket.sendMessage(from, { text: 'Movie search queue is busy. Try again shortly.' }, { quoted: msg }); return; }
    await socket.sendMessage(from, { text: `Searching movies for “${cleanText(query, 100)}”… Results will arrive when ready.` }, { quoted: msg });
  }
};
