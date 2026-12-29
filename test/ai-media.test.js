'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const aiMedia = require('../plugins/ai-media');
const { loadPlugins } = require('../plugin-loader');

const originalGet = axios.get;
const originalKey = process.env.PAKIDEV_API_KEY;
process.env.PAKIDEV_API_KEY = 'test-pakidev-key';
test.after(() => {
  axios.get = originalGet;
  if (originalKey === undefined) delete process.env.PAKIDEV_API_KEY;
  else process.env.PAKIDEV_API_KEY = originalKey;
});

function context(command, args) {
  const sent = [];
  const from = '12345678901@s.whatsapp.net';
  return {
    args,
    command,
    footer: '> RED DRAGON DFS',
    from,
    msg: { key: { remoteJid: from, id: 'test-message' } },
    socket: { sent, async sendMessage(jid, content, options) { sent.push({ jid, content, options }); return { key: { id: `send-${sent.length}` } }; } }
  };
}

test('AI media commands register image and video aliases', () => {
  const registry = loadPlugins();
  assert.equal(registry.get('aiimage'), aiMedia);
  assert.equal(registry.get('aivideo'), aiMedia);
});

test('AI image command calls Pakidev and sends the returned image', async () => {
  let request;
  axios.get = async (url, options) => {
    request = { url, options };
    return { data: { ok: true, data: { image_url: 'https://cdn.test/generated.png' } } };
  };
  const ctx = context('aiimage', ['a', 'red', 'dragon', '--style=anime']);
  await aiMedia.run(ctx);
  assert.equal(request.url, 'https://api.pakidev.com/v1/aiimage');
  assert.deepEqual(request.options.params, { prompt: 'a red dragon', style: 'anime', width: 512, height: 512 });
  assert.equal(request.options.headers['x-api-key'], 'test-pakidev-key');
  assert.equal(ctx.socket.sent.at(-1).content.image.url, 'https://cdn.test/generated.png');
});

test('AI video command starts generation and sends an immediately available video', async () => {
  let request;
  axios.get = async (url, options) => {
    request = { url, options };
    return { data: { ok: true, data: { job_id: 'job-1', status: 'completed', video_url: 'https://cdn.test/generated.mp4' } } };
  };
  const ctx = context('aivideo', ['a', 'red', 'dragon', 'flies', '--duration=8', '--ratio=9:16']);
  await aiMedia.run(ctx);
  assert.equal(request.url, 'https://api.pakidev.com/v1/aivideo');
  assert.deepEqual(request.options.params, { prompt: 'a red dragon flies', duration: 8, aspect_ratio: '9:16' });
  assert.equal(ctx.socket.sent.some(item => item.content.video?.url === 'https://cdn.test/generated.mp4'), true);
});

test('AI video rejects unsupported durations before making an API request', async () => {
  let calls = 0;
  axios.get = async () => { calls += 1; return { data: {} }; };
  const ctx = context('aivideo', ['a', 'scene', '--duration=13']);
  await aiMedia.run(ctx);
  assert.equal(calls, 0);
  assert.match(ctx.socket.sent.at(-1).content.text, /4 to 12 seconds/);
});
