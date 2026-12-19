'use strict';

const axios = require('axios');
const settings = require('../settings');

const TIMEOUT_MS = 15000;

function baseUrl() {
  const value = String(settings.dfsApiUrl || settings.dfsApiBaseUrl || '').trim();
  if (!value) throw new Error('DFS_API_BASE_URL is not configured on the bot host.');
  const parsed = new URL(value);
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('DFS_API_BASE_URL must use HTTP or HTTPS.');
  }
  return parsed.origin;
}

function requestConfig(params = {}, timeout = TIMEOUT_MS) {
  const headers = { Accept: 'application/json, application/octet-stream, video/*, audio/*' };
  if (settings.dfsApiKey) headers.Authorization = 'Bearer ' + settings.dfsApiKey;
  return { params, headers, timeout, validateStatus: () => true };
}

async function get(path, params = {}) {
  if (!String(path || '').startsWith('/api/')) {
    throw new Error('DFS API client only allows /api/ routes.');
  }
  let response;
  try {
    response = await axios.get(baseUrl() + path, requestConfig(params));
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
    throw new Error(response.data.message || response.data.error?.message || response.data.error || 'DFS API reported failure.');
  }
  return response.data;
}

async function getBinary(path, params = {}, options = {}) {
  if (!String(path || '').startsWith('/api/')) {
    throw new Error('DFS API client only allows /api/ routes.');
  }
  let response;
  try {
    response = await axios.get(baseUrl() + path, {
      ...requestConfig(params, options.timeout || 15 * 60 * 1000),
      responseType: 'arraybuffer',
      maxContentLength: options.maxBytes || 100 * 1024 * 1024,
      maxBodyLength: options.maxBytes || 100 * 1024 * 1024
    });
  } catch (error) {
    if (error.code === 'ECONNABORTED') throw new Error('DFS media download timed out.');
    throw new Error('Cannot download media from DFS backend: ' + (error.code || error.message));
  }

  const mime = String(response.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
  const buffer = Buffer.from(response.data || []);
  if (response.status < 200 || response.status >= 300) {
    let detail = 'HTTP ' + response.status;
    try {
      const payload = JSON.parse(buffer.toString('utf8'));
      detail = payload.error?.message || payload.error || payload.message || detail;
    } catch (_) {}
    throw new Error('DFS media request failed: ' + detail);
  }
  if (!buffer.length) throw new Error('DFS backend returned an empty media file.');
  if (mime.includes('application/json') || mime.includes('text/html')) {
    let detail = 'Backend returned an error response instead of media.';
    try {
      const payload = JSON.parse(buffer.toString('utf8'));
      detail = payload.error?.message || payload.error || payload.message || detail;
    } catch (_) {}
    throw new Error(String(detail));
  }
  return { buffer, mime, headers: response.headers };
}

async function health() {
  return get('/api');
}

async function modules() {
  return get('/api/v1/modules');
}

module.exports = { get, getBinary, health, modules };
