'use strict';

const axios = require('axios');
const settings = require('../settings');

const TIMEOUT_MS = 15000;

function baseUrl() {
  const value = String(settings.dfsApiBaseUrl || '').trim();
  if (!value) throw new Error('DFS_API_BASE_URL is not configured on the bot host.');
  const parsed = new URL(value);
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('DFS_API_BASE_URL must use HTTP or HTTPS.');
  }
  return parsed.origin;
}

async function get(path, params = {}) {
  if (!String(path || '').startsWith('/api/')) {
    throw new Error('DFS API client only allows /api/ routes.');
  }
  const headers = { Accept: 'application/json' };
  if (settings.dfsApiKey) headers.Authorization = 'Bearer ' + settings.dfsApiKey;

  let response;
  try {
    response = await axios.get(baseUrl() + path, {
      params,
      headers,
      timeout: TIMEOUT_MS,
      validateStatus: () => true
    });
  } catch (error) {
    if (error.code === 'ECONNABORTED') throw new Error('DFS backend request timed out.');
    throw new Error('Cannot reach DFS backend: ' + (error.code || error.message));
  }

  const contentType = String(response.headers?.['content-type'] || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    throw new Error('DFS backend returned non-JSON content (HTTP ' + response.status + ').');
  }
  if (response.status < 200 || response.status >= 300) {
    const payload = response.data || {};
    const detail = typeof payload.error === 'string'
      ? payload.error
      : payload.error?.message || payload.message || 'Request failed';
    throw new Error('DFS backend HTTP ' + response.status + ': ' + detail);
  }
  if (response.data?.success === false) {
    throw new Error(response.data.message || response.data.error?.message || 'DFS API reported failure.');
  }
  return response.data;
}

async function health() {
  return get('/api');
}

async function modules() {
  return get('/api/v1/modules');
}

module.exports = { get, health, modules };
