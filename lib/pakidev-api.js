'use strict';

const axios = require('axios');

const API_BASE = 'https://api.pakidev.com/v1';
const REQUEST_TIMEOUT_MS = 30000;
const ALLOWED_PATHS = new Set(['/ai', '/aiimage', '/aivideo', '/aivideo/status']);

function getApiKey(env = process.env) {
  return String(env.PAKIDEV_API_KEY || '').trim();
}

async function requestPakidev(path, params = {}, apiKey = getApiKey(), options = {}) {
  if (!ALLOWED_PATHS.has(path)) throw new Error('Unsupported Pakidev API route.');
  if (!apiKey) {
    const error = new Error('Set PAKIDEV_API_KEY in the bot environment. Get a key at https://api.pakidev.com/.');
    error.code = 'PAKIDEV_API_KEY_MISSING';
    throw error;
  }

  const response = await axios.get(API_BASE + path, {
    params,
    headers: { 'x-api-key': apiKey },
    timeout: options.timeout || REQUEST_TIMEOUT_MS,
    maxContentLength: 8 * 1024 * 1024
  });
  if (response.data?.ok === false || response.data?.success === false) {
    const error = new Error(response.data.message || response.data.error || 'Pakidev rejected the request.');
    error.response = { status: response.status, data: response.data };
    throw error;
  }
  return response.data;
}

module.exports = {
  API_BASE,
  REQUEST_TIMEOUT_MS,
  getApiKey,
  requestPakidev
};
