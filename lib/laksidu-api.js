'use strict';

const axios = require('axios');

const API_BASE = 'https://api.laksidu.site';
const SEARCH_PATH = '/themoviebox/search';
const REQUEST_TIMEOUT_MS = 12000;
const DOCUMENTED_PATHS = new Set([
  '/themoviebox/search',
  '/themoviebox/info',
  '/themoviebox/tvshow',
  '/themoviebox/episode',
  '/themoviebox/dl'
]);

function getApiKey(env = process.env) {
  return String(env.LAKIYA_API_KEY || env.LAKSIDU_API_KEY || '').trim();
}

async function requestTheMovieBox(path, params, apiKey = getApiKey()) {
  if (!DOCUMENTED_PATHS.has(path)) throw new Error('Unsupported TheMovieBox API route.');
  if (!apiKey) {
    const error = new Error('Set LAKIYA_API_KEY in the bot environment. Register at api.laksidu.site to get a personal API key.');
    error.code = 'LAKIYA_API_KEY_MISSING';
    throw error;
  }

  const response = await axios.get(API_BASE + path, {
    params,
    headers: { 'x-api-key': apiKey },
    timeout: REQUEST_TIMEOUT_MS
  });
  if (response.data?.status === false || response.data?.success === false) {
    const error = new Error(response.data.message || 'TheMovieBox request was rejected.');
    error.response = { status: response.status, data: response.data };
    throw error;
  }
  return response.data;
}

async function searchTheMovieBox(query, apiKey = getApiKey(), options = {}) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) throw new Error('A search query is required.');
  const page = Number.isInteger(Number(options.page)) && Number(options.page) > 0
    ? Number(options.page)
    : 1;
  const type = String(options.type || 'all').trim() || 'all';
  return requestTheMovieBox(SEARCH_PATH, { query: cleanQuery, page, type }, apiKey);
}

async function downloadTheMovieBox({ url, se, ep, quality, id }, apiKey = getApiKey()) {
  if (!url || se === undefined || ep === undefined || !quality || id === undefined) {
    throw new Error('TheMovieBox download requires url, se, ep, quality, and id.');
  }
  return requestTheMovieBox('/themoviebox/dl', { url, se, ep, quality, id }, apiKey);
}

module.exports = {
  API_BASE,
  SEARCH_PATH,
  REQUEST_TIMEOUT_MS,
  getApiKey,
  requestTheMovieBox,
  searchTheMovieBox,
  downloadTheMovieBox
};
