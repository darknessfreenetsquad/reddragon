'use strict';

const { redDragon } = require('../lib/response-style');
const { getApiKey, searchTheMovieBox, downloadTheMovieBox } = require('../lib/laksidu-api');

const ARRAY_KEYS = ['results', 'items', 'movies', 'videos', 'list', 'records', 'searchResults', 'search_results', 'content', 'data', 'result'];
const TITLE_KEYS = ['title', 'name', 'movieName', 'movie_name', 'filmName', 'videoTitle', 'seriesName', 'originalTitle'];
const URL_KEYS = ['url', 'link', 'href', 'detailUrl', 'detail_url', 'webUrl'];
const ID_KEYS = ['id', 'movieId', 'movie_id', 'itemId', 'item_id', 'theMovieId'];
const YEAR_KEYS = ['year', 'releaseYear', 'release_year', 'releaseDate', 'release_date'];
const DOWNLOAD_URL_KEYS = ['downloadUrl', 'download_url', 'directUrl', 'direct_url', 'streamUrl', 'stream_url', 'proxyUrl', 'proxy_url', 'fileUrl', 'file_url', 'videoUrl', 'video_url', 'src', 'url', 'link'];

function firstValue(item, keys) {
  for (const key of keys) {
    const value = item?.[key];
    if (value !== undefined && value !== null && String(value).trim()) return value;
  }
  return '';
}

function extractItems(payload) {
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

function findDownloadUrl(payload) {
  const seen = new Set();
  function walk(value, depth = 0) {
    if (typeof value === 'string') return /^https?:\/\//i.test(value) ? value : '';
    if (!value || typeof value !== 'object' || depth > 5 || seen.has(value)) return '';
    seen.add(value);
    for (const key of DOWNLOAD_URL_KEYS) {
      if (typeof value[key] === 'string' && /^https?:\/\//i.test(value[key])) return value[key];
    }
    for (const key of ['data', 'result', 'results', 'download', 'file', 'video', 'stream', 'links', 'sources']) {
      const found = walk(value[key], depth + 1);
      if (found) return found;
    }
    return '';
  }
  return walk(payload);
}

function clean(value, max = 180) {
  return String(value || '').replace(/[\r\n]+/g, ' ').trim().slice(0, max);
}

function formatResult(item, index) {
  const title = clean(firstValue(item, TITLE_KEYS), 100) || 'Untitled result';
  const year = clean(firstValue(item, YEAR_KEYS), 16).match(/\d{4}/)?.[0] || '';
  const type = clean(item.type || item.mediaType || item.media_type, 28);
  const url = clean(firstValue(item, URL_KEYS), 360);
  const id = clean(firstValue(item, ID_KEYS), 80);
  const lines = [`${index + 1}. *${title}*${year ? ` (${year})` : ''}`];
  if (type) lines.push(`Type: ${type}`);
  if (id) lines.push(`ID: ${id}`);
  if (/^https?:\/\//i.test(url)) lines.push(`🔗 ${url}`);
  return lines.join('\n');
}

function apiError(error) {
  if (error?.code === 'LAKIYA_API_KEY_MISSING') return 'Set LAKIYA_API_KEY in the bot environment. Register at api.laksidu.site for a personal key.';
  const status = Number(error?.response?.status);
  if (status === 401 || status === 403) return 'Laksidu rejected the API key. Check LAKIYA_API_KEY and its status.';
  if (status === 429) return 'The Laksidu API rate limit was reached. Try again later.';
  return clean(error?.response?.data?.message || error?.message || 'Unknown API error.', 220);
}

module.exports = {
  commands: ['movie', 'movies'],
  extractItems,
  findDownloadUrl,
  formatResult,
  async run(ctx) {
    const { socket, from, msg, args = [], footer } = ctx;
    const action = String(args[0] || '').toLowerCase();
    const apiKey = getApiKey();

    if (action === 'dl' || action === 'download') {
      if (args.length < 6) {
        await socket.sendMessage(from, {
          text: redDragon('MOVIE DOWNLOAD', [
            'Usage: .movie dl <detail-url> <season> <episode> <quality> <id>',
            'The API requires url, se, ep, quality, and id.'
          ], footer)
        }, { quoted: msg });
        return;
      }
      const [, url, se, ep, quality, id] = args;
      await socket.sendMessage(from, { react: { text: '⬇️', key: msg.key } }).catch(() => {});
      try {
        const payload = await downloadTheMovieBox({ url, se, ep, quality, id }, apiKey);
        const downloadUrl = findDownloadUrl(payload);
        if (!downloadUrl) {
          const apiMessage = payload?.message || payload?.error || 'The API response did not include a recognizable download URL.';
          await socket.sendMessage(from, {
            text: redDragon('MOVIE DOWNLOAD', [clean(apiMessage, 220), 'TheMovieBox `/dl` was reached, but no media URL could be extracted.'], footer)
          }, { quoted: msg });
          return;
        }
        const caption = redDragon('MOVIE DOWNLOAD', [`Quality: ${clean(quality, 24)}`, 'Source: Laksidu TheMovieBox'], footer);
        try {
          await socket.sendMessage(from, { video: { url: downloadUrl }, mimetype: 'video/mp4', caption }, { quoted: msg });
        } catch (sendError) {
          console.warn('[MOVIE] WhatsApp media upload failed; sending the returned link:', sendError.message);
          await socket.sendMessage(from, { text: redDragon('MOVIE DOWNLOAD LINK', [`Quality: ${clean(quality, 24)}`, downloadUrl], footer) }, { quoted: msg });
        }
      } catch (error) {
        console.error('[MOVIE] TheMovieBox download failed:', error.message);
        await socket.sendMessage(from, { text: redDragon('MOVIE DOWNLOAD FAILED', [apiError(error)], footer) }, { quoted: msg });
      }
      return;
    }

    const query = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
    if (!query) {
      await socket.sendMessage(from, {
        text: redDragon('LAKIYA MOVIE SEARCH', [
          'Usage: .movie <movie or show title>',
          'Download usage: .movie dl <detail-url> <season> <episode> <quality> <id>'
        ], footer)
      }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, { react: { text: '🎬', key: msg.key } }).catch(() => {});
    try {
      const payload = await searchTheMovieBox(query, apiKey, { page: 1, type: 'all' });
      const items = extractItems(payload);
      const unique = [];
      const seen = new Set();
      for (const item of items) {
        const identity = [firstValue(item, TITLE_KEYS), firstValue(item, YEAR_KEYS), firstValue(item, URL_KEYS)]
          .map(value => String(value || '').trim().toLowerCase()).join('|');
        if (seen.has(identity)) continue;
        seen.add(identity);
        unique.push(item);
      }
      let lines;
      if (!unique.length) lines = [`No TheMovieBox results found for “${clean(query, 120)}”.`];
      else if (unique.slice(0, 5).every(item => !firstValue(item, TITLE_KEYS))) {
        lines = ['The API returned results in an unrecognized format.'];
      } else {
        lines = unique.slice(0, 5).map(formatResult);
        lines.push('Download with: .movie dl <detail-url> <season> <episode> <quality> <id>');
      }
      await socket.sendMessage(from, { text: redDragon('LAKIYA MOVIE SEARCH', lines, footer) }, { quoted: msg });
    } catch (error) {
      console.error('[MOVIE] TheMovieBox search failed:', error.message);
      await socket.sendMessage(from, { text: redDragon('LAKIYA MOVIE SEARCH FAILED', [apiError(error)], footer) }, { quoted: msg });
    }
  }
};
