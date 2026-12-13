'use strict';

const axios = require('axios');

const DEFAULT_BASE_URL = 'https://api.reddragonrsa.com';
const REQUEST_TIMEOUT_MS = 45_000;

function getBaseUrl() {
  const raw = String(process.env.DFS_API_BASE_URL || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  let parsed;
  try { parsed = new URL(raw); } catch { throw new Error('DFS_API_BASE_URL is not a valid URL.'); }
  const localHttp = parsed.protocol === 'http:' && ['localhost', '127.0.0.1', '::1'].includes(parsed.hostname);
  if (parsed.protocol !== 'https:' && !localHttp) throw new Error('DFS_API_BASE_URL must use HTTPS, except for localhost testing.');
  return raw;
}

function headers({ protectedRoute = true, headers = {} } = {}) {
  const token = String(process.env.DFS_API_TOKEN || '').trim();
  if (protectedRoute && !token) throw new Error('Set DFS_API_TOKEN in the bot server environment.');
  return {
    Accept: 'application/json',
    ...(protectedRoute && token ? { Authorization: `Bearer ${token}` } : {}),
    ...headers
  };
}

function providerError(response) {
  const data = response?.data;
  const error = new Error(data?.error || data?.message || `DFS API request failed with HTTP ${response?.status || 'unknown'}.`);
  error.status = response?.status;
  error.code = data?.code;
  return error;
}

async function get(path, params = {}, options = {}) {
  const response = await axios.get(`${getBaseUrl()}${path}`, {
    params,
    timeout: options.timeout || REQUEST_TIMEOUT_MS,
    headers: headers(options),
    responseType: options.responseType || 'json',
    maxContentLength: options.maxContentLength || 20 * 1024 * 1024,
    maxBodyLength: options.maxBodyLength || 20 * 1024 * 1024,
    validateStatus: () => true
  });
  if (response.status < 200 || response.status >= 300) throw providerError(response);
  return response;
}

async function postBuffer(path, buffer, filename, mime, options = {}) {
  const response = await axios.post(`${getBaseUrl()}${path}`, buffer, {
    timeout: options.timeout || 60_000,
    headers: headers({
      ...options,
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-File-Name': String(filename || 'media.bin'),
        'X-File-Mime': String(mime || 'application/octet-stream'),
        ...(options.headers || {})
      }
    }),
    maxContentLength: 2 * 1024 * 1024,
    maxBodyLength: 20 * 1024 * 1024,
    validateStatus: () => true
  });
  if (response.status < 200 || response.status >= 300) throw providerError(response);
  return response;
}

module.exports = { getBaseUrl, get, postBuffer, REQUEST_TIMEOUT_MS };
