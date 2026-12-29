'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const { API_BASE, getApiKey, requestPakidev } = require('../lib/pakidev-api');

const originalGet = axios.get;
const originalKey = process.env.PAKIDEV_API_KEY;
test.after(() => {
  axios.get = originalGet;
  if (originalKey === undefined) delete process.env.PAKIDEV_API_KEY;
  else process.env.PAKIDEV_API_KEY = originalKey;
});

test('Pakidev client uses the x-api-key header and supplied endpoint parameters', async () => {
  let request;
  axios.get = async (url, options) => {
    request = { url, options };
    return { status: 200, data: { ok: true, data: { response: 'hello' } } };
  };
  const result = await requestPakidev('/ai', { prompt: 'hello' }, 'test-key');
  assert.equal(request.url, `${API_BASE}/ai`);
  assert.deepEqual(request.options.params, { prompt: 'hello' });
  assert.deepEqual(request.options.headers, { 'x-api-key': 'test-key' });
  assert.equal(result.data.response, 'hello');
});

test('Pakidev client rejects unknown routes and missing API keys without a request', async () => {
  let calls = 0;
  axios.get = async () => { calls += 1; return { data: {} }; };
  await assert.rejects(requestPakidev('/not-a-route', {}, 'key'), /Unsupported Pakidev API route/);
  await assert.rejects(requestPakidev('/ai', {}, ''), error => error.code === 'PAKIDEV_API_KEY_MISSING');
  assert.equal(calls, 0);
  assert.equal(getApiKey({ PAKIDEV_API_KEY: '  secret  ' }), 'secret');
});
