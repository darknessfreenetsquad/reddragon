'use strict';

const axios = require('axios');
const { redDragon } = require('../../lib/response-style');

const SEARCH_PATH = '/search/tiktoksearch';
const REQUEST_TIMEOUT_MS = 20000;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_RESULTS = 6;
const MAX_QUERY_LENGTH = 200;

function getSearchEndpoint() {
  const configuredBase = process.env.TIKTOK_SEARCH_API_BASE;
  if (!configuredBase) {
    throw new Error('TikTok search is not configured. Set TIKTOK_SEARCH_API_BASE to the HTTPS API origin.');
  }

  let base;
  try {
    base = new URL(configuredBase);
  } catch {
    throw new Error('TIKTOK_SEARCH_API_BASE must be a valid HTTPS URL.');
  }
  if (base.protocol !== 'https:') {
    throw new Error('TIKTOK_SEARCH_API_BASE must use HTTPS.');
  }
  return `${base.origin}${SEARCH_PATH}`;
}

function shuffle(items) {
  const shuffled = items.slice();
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  return shuffled;
}

function validVideoUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function cleanText(value, fallback, maxLength) {
  const cleaned = String(value || fallback).replace(/[\r\n\t]+/g, ' ').trim();
  return (cleaned || fallback).slice(0, maxLength);
}

module.exports = {
  commands: ['tiktoksearch', 'ttsearch'],
  async run(ctx) {
    const { socket, from, msg, args, prefix = '.', footer = '' } = ctx;
    const query = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();

    if (!query) {
      await socket.sendMessage(from, {
        text: redDragon('TIKTOK SEARCH', [`Usage: ${prefix}tiktoksearch <search terms>`], footer)
      }, { quoted: msg });
      return;
    }
    if (query.length > MAX_QUERY_LENGTH) {
      await socket.sendMessage(from, {
        text: redDragon('TIKTOK SEARCH', [`Keep the search query to ${MAX_QUERY_LENGTH} characters or fewer.`], footer)
      }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, { react: { text: '⏳', key: msg.key } });
    let sent = 0;
    try {
      const endpoint = getSearchEndpoint();
      const { data } = await axios.get(endpoint, {
        params: { query },
        timeout: REQUEST_TIMEOUT_MS,
        maxContentLength: MAX_RESPONSE_BYTES,
        maxBodyLength: MAX_RESPONSE_BYTES,
        headers: { Accept: 'application/json', 'User-Agent': 'RedDragon WhatsApp Bot' }
      });

      const rawResults = Array.isArray(data?.meta) ? data.meta : [];
      const results = shuffle(rawResults)
        .map(result => ({
          title: cleanText(result?.title, 'TikTok video', 160),
          videoUrl: validVideoUrl(result?.hd)
        }))
        .filter(result => result.videoUrl)
        .slice(0, MAX_RESULTS);

      if (!results.length) {
        await socket.sendMessage(from, {
          text: redDragon('TIKTOK SEARCH', [`No usable video results were found for “${query}”.`], footer)
        }, { quoted: msg });
        await socket.sendMessage(from, { react: { text: '❌', key: msg.key } });
        return;
      }

      // Baileys does not provide the source bot's carousel or album methods.
      // Send at most six individual video messages instead.
      for (let index = 0; index < results.length; index += 1) {
        const result = results[index];
        const caption = redDragon('TIKTOK SEARCH RESULT', [
          `Search: ${cleanText(query, '', 200)}`,
          `Result ${index + 1} of ${results.length}`,
          `Title: ${result.title}`,
          'Source: TikTok Search'
        ], footer);
        await socket.sendMessage(from, {
          video: { url: result.videoUrl },
          caption
        }, { quoted: msg });
        sent += 1;
      }
      await socket.sendMessage(from, { react: { text: '✅', key: msg.key } });
    } catch (error) {
      console.error('[TIKTOK SEARCH] Request failed:', error.message);
      const detail = sent
        ? `The search stopped after sending ${sent} result${sent === 1 ? '' : 's'}. Check the API configuration or try again.`
        : (error.message || 'The TikTok search service is unavailable.');
      await socket.sendMessage(from, {
        text: redDragon('TIKTOK SEARCH FAILED', [detail], footer)
      }, { quoted: msg });
      await socket.sendMessage(from, { react: { text: '❌', key: msg.key } });
    }
  }
};
