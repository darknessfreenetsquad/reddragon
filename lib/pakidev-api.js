'use strict';

const axios = require('axios');
const routeManifest = require('./pakidev-routes.json');

const API_BASE = routeManifest.base_url;
const REQUEST_TIMEOUT_MS = 30000;
const ALLOWED_PATHS = new Set(routeManifest.routes.map(route => route.path));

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
  if (!params || typeof params !== 'object' || Array.isArray(params)) throw new Error('Pakidev query parameters must be an object.');
  const entries = Object.entries(params);
  if (entries.length > 12) throw new Error('Pakidev requests may contain at most 12 query parameters.');
  const safeParams = {};
  for (const [key, value] of entries) {
    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(key)) throw new Error(`Invalid Pakidev query parameter: ${key}`);
    if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
      throw new Error(`Pakidev query parameter ${key} must be a scalar value.`);
    }
    const text = String(value);
    if (text.length > 3000 || /\u0000/.test(text)) throw new Error(`Pakidev query parameter ${key} is too long or invalid.`);
    safeParams[key] = value;
  }

  const response = await axios.get(API_BASE + path, {
    params: safeParams,
    headers: { 'x-api-key': apiKey },
    timeout: options.timeout || REQUEST_TIMEOUT_MS,
    maxContentLength: 8 * 1024 * 1024,
    maxBodyLength: 8 * 1024 * 1024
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
  ALLOWED_PATHS,
  getApiKey,
  requestPakidev
};
