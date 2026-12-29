'use strict';

const { redDragon } = require('../lib/response-style');
const { getApiKey, searchTheMovieBox } = require('../lib/laksidu-api');

const ARRAY_KEYS = ['results', 'items', 'movies', 'videos', 'list', 'records', 'searchResults', 'search_results', 'content', 'data', 'result'];
const TITLE_KEYS = ['title', 'name', 'movieName', 'movie_name', 'filmName', 'videoTitle', 'seriesName', 'originalTitle'];
const URL_KEYS = ['url', 'link', 'href', 'detailUrl', 'detail_url', 'webUrl', 'videoUrl'];
const YEAR_KEYS = ['year', 'releaseYear', 'release_year', 'releaseDate', 'release_date'];
const DESCRIPTION_KEYS = ['overview', 'description', 'plot', 'summary'];

function firstValue(item, keys) {
  for (const key of keys) {
    const value = item?.[key];
    if (value !== undefined && value !== null && String(value).trim()) return value;
  }
  return '';
}

function extractSearchItems(payload) {
  const visited = new Set();
  function walk(value, depth = 0) {
    if (Array.isArray(value)) {
      const objects = value.filter(item => item && typeof item === 'object' && !Array.isArray(item));
      return objects.length ? objects : null;
    }
    if (!value || typeof value !== 'object' || depth > 4 || visited.has(value)) return null;
    visited.add(value);
    for (const key of ARRAY_KEYS) {
      if (Array.isArray(value[key])) {
        const found = walk(value[key], depth + 1);
        if (found) return found;
      }
    }
    for (const key of ARRAY_KEYS) {
      if (value[key] && typeof value[key] === 'object') {
        const found = walk(value[key], depth + 1);
        if (found) return found;
      }
    }
    return null;
  }
  return walk(payload) || [];
}

function clean(value, max = 180) {
  return String(value || '').replace(/[\r\n]+/g, ' ').trim().slice(0, max);
}

function formatResult(item, index) {
  const title = clean(firstValue(item, TITLE_KEYS), 110) || 'Untitled result';
  const yearValue = firstValue(item, YEAR_KEYS);
  const year = clean(yearValue, 12).match(/\d{4}/)?.[0] || '';
  const url = clean(firstValue(item, URL_KEYS), 420);
  const description = clean(firstValue(item, DESCRIPTION_KEYS), 150);
  const type = clean(item.type || item.mediaType || item.media_type, 24);
  const lines = [`${index + 1}. *${title}*${year ? ` (${year})` : ''}`];
  if (type) lines.push(`Type: ${type}`);
  if (description) lines.push(description);
  if (/^https?:\/\//i.test(url)) lines.push(`🔗 ${url}`);
  return lines.join('\n');
}

function friendlyError(error) {
  if (error?.code === 'LAKIYA_API_KEY_MISSING') return 'TheMovieBox search needs a personal key. Set LAKIYA_API_KEY in the bot environment.';
  const status = Number(error?.response?.status);
  if (status === 401 || status === 403) return 'Laksidu rejected the API key. Check LAKIYA_API_KEY and the key status at api.laksidu.site.';
  if (status === 429) return 'The Laksidu API rate limit was reached. Try again later.';
  const message = error?.response?.data?.message || error?.message || 'Unknown API error.';
  return `TheMovieBox search failed: ${clean(message, 180)}`;
}

module.exports = {
  commands: ['video'],
  extractSearchItems,
  formatResult,
  friendlyError,
  async run(ctx) {
    const { socket, from, msg, args = [], footer } = ctx;
    const query = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
    if (!query) {
      await socket.sendMessage(from, {
        text: redDragon('THEMOVIEBOX SEARCH', ['Usage: .video <movie or show title>', 'Example: .video Wednesday', 'This searches TheMovieBox; use .ytsearch for YouTube results.'], footer)
      }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, { react: { text: '🎬', key: msg.key } }).catch(() => {});
    try {
      const payload = await searchTheMovieBox(query, getApiKey(), { page: 1, type: 'all' });
      const items = extractSearchItems(payload);
      const unique = [];
      const seen = new Set();
      for (const item of items) {
        const identity = [firstValue(item, TITLE_KEYS), firstValue(item, YEAR_KEYS), firstValue(item, URL_KEYS)]
          .map(value => String(value || '').trim().toLowerCase()).join('|');
        if (seen.has(identity)) continue;
        seen.add(identity);
        unique.push(item);
      }
      const lines = unique.length
        ? unique.slice(0, 5).map(formatResult)
        : [`No TheMovieBox results found for “${clean(query, 120)}”.`];
      if (unique.length && unique.slice(0, 5).every(item => !firstValue(item, TITLE_KEYS))) {
        lines.splice(0, lines.length, 'The API returned results in an unrecognized format. Please contact the bot owner to review the API response.');
      }
      await socket.sendMessage(from, {
        text: redDragon('THEMOVIEBOX VIDEO SEARCH', lines, footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[VIDEO] TheMovieBox search failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('THEMOVIEBOX SEARCH FAILED', [friendlyError(error)], footer)
      }, { quoted: msg });
    }
  }
};
