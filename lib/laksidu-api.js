'use strict';

const axios = require('axios');

const API_BASE = 'https://api.laksidu.site';
const SEARCH_PATH = '/themoviebox/search';
const REQUEST_TIMEOUT_MS = 12000;

function getApiKey(env = process.env) {
  return String(env.LAKIYA_API_KEY || env.LAKSIDU_API_KEY || '').trim();
}

async function searchTheMovieBox(query, apiKey = getApiKey(), options = {}) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) throw new Error('A search query is required.');
  if (!apiKey) {
    const error = new Error('Set LAKIYA_API_KEY in the bot environment. Register at api.laksidu.site to get a personal API key.');
    error.code = 'LAKIYA_API_KEY_MISSING';
    throw error;
  }

  const page = Number.isInteger(Number(options.page)) && Number(options.page) > 0
    ? Number(options.page)
    : 1;
  const type = String(options.type || 'all').trim() || 'all';
  const response = await axios.get(API_BASE + SEARCH_PATH, {
    params: { query: cleanQuery, page, type },
    headers: { 'x-api-key': apiKey },
    timeout: REQUEST_TIMEOUT_MS
  });

  if (response.data?.status === false || response.data?.success === false) {
    const error = new Error(response.data.message || 'TheMovieBox search request was rejected.');
    error.response = { status: response.status, data: response.data };
    throw error;
  }
  return response.data;
}

module.exports = {
  API_BASE,
  SEARCH_PATH,
  REQUEST_TIMEOUT_MS,
  getApiKey,
  searchTheMovieBox
};
