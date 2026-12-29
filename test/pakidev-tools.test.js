'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const tools = require('../lib/pakidev-tools');
const plugin = require('../plugins/pakidev');
const { loadPlugins } = require('../plugin-loader');

const originalGet = axios.get;
const originalKey = process.env.PAKIDEV_API_KEY;
process.env.PAKIDEV_API_KEY = 'test-pakidev-key';
test.after(() => {
  axios.get = originalGet;
  if (originalKey === undefined) delete process.env.PAKIDEV_API_KEY;
  else process.env.PAKIDEV_API_KEY = originalKey;
});

function context(args = [], senderNumber = '10000000001') {
  const sent = [];
  const from = `${senderNumber}@s.whatsapp.net`;
  return {
    args,
    command: 'paki',
    senderNumber,
    from,
    footer: '> RED DRAGON DFS',
    msg: { key: { remoteJid: from, id: 'test-message' } },
    socket: { sent, async sendMessage(jid, content, options) { sent.push({ jid, content, options }); return { key: { id: `sent-${sent.length}` } }; } }
  };
}

test('Pakidev plugin registers one generic route browser without duplicate bot command names', () => {
  const registry = loadPlugins();
  assert.equal(registry.get('paki'), plugin);
  assert.equal(registry.get('pakidev'), plugin);
  assert.equal(registry.get('pakihelp'), plugin);
  assert.equal(tools.ROUTES.size, 124);
  assert.equal(new Set([...tools.ROUTES.keys()]).size, tools.ROUTES.size);
});

test('route arguments accept positional common inputs and multi-word key=value values', () => {
  assert.deepEqual(tools.parseQueryArgs(['Durban'], 'city'), { city: 'Durban' });
  assert.deepEqual(tools.parseQueryArgs(['text=Hello', 'world', 'to=si', 'from=en'], ''), {
    text: 'Hello world', to: 'si', from: 'en'
  });
  assert.throws(() => tools.parseQueryArgs(['unkeyed', 'value'], ''), /key=value/);
  assert.throws(() => tools.parseQueryArgs(['prompt=' + 'x'.repeat(3001)], ''), /under 3000/);
});

test('generic Pakidev command sends allowlisted route parameters and API key header', async () => {
  let request;
  axios.get = async (url, options) => {
    request = { url, options };
    return { status: 200, data: { ok: true, data: { temperature: 22, city: 'Durban' } } };
  };
  const ctx = context(['/weather', 'city=Durban']);
  await tools.runGenericCommand(ctx);
  assert.equal(request.url, 'https://api.pakidev.com/v1/weather');
  assert.deepEqual(request.options.params, { city: 'Durban' });
  assert.equal(request.options.headers['x-api-key'], 'test-pakidev-key');
  assert.match(ctx.socket.sent.at(-1).content.text, /Durban/);
});

test('sensitive and unknown routes cannot be called through the generic command', async () => {
  let calls = 0;
  axios.get = async () => { calls += 1; return { data: {} }; };
  const ctx = context(['/curl', 'url=https://example.com']);
  await tools.runGenericCommand(ctx);
  assert.equal(calls, 0);
  assert.match(ctx.socket.sent.at(-1).content.text, /Unknown or restricted route/);
  assert.equal(tools.routePath('/moviebox/stream'), null);
  assert.equal(tools.routePath('/tempnumber'), null);
});

test('overlapping existing downloader commands route through Pakidev with url parameters', () => {
  const mapped = tools.paramsForMappedCommand('facebook', ['https://www.facebook.com/post/123']);
  assert.deepEqual(mapped, { path: '/facebook', params: { url: 'https://www.facebook.com/post/123' } });
  assert.throws(() => tools.paramsForMappedCommand('instagram', ['not-a-url']), /complete http or https URL/);
});

test('bulk media and oversized generation parameters are bounded before API requests', () => {
  assert.throws(() => tools.validateKnownLimits('/random', { count: '99' }), /1 to 5/);
  assert.throws(() => tools.validateKnownLimits('/screenrecord', { seconds: '6' }), /1 to 5/);
  assert.throws(() => tools.validateKnownLimits('/cinesubz/download', { max_episodes: '90' }), /1 to 5/);
  assert.throws(() => tools.validateKnownLimits('/aivideo', { duration: '13' }), /4 to 12/);
  assert.doesNotThrow(() => tools.validateKnownLimits('/aivideo', { duration: '5', aspect_ratio: '9:16' }));
});

test('API response output redacts credentials and finds media links', () => {
  assert.deepEqual(tools.redact({ token: 'do-not-show', nested: { api_key: 'also-secret', name: 'safe' } }), {
    token: '[redacted]', nested: { api_key: '[redacted]', name: 'safe' }
  });
  assert.deepEqual(tools.collectLinks({ data: { video_url: 'https://cdn.test/video.mp4' } }), [
    { key: 'video_url', url: 'https://cdn.test/video.mp4' }
  ]);
});

test('catalog poster URLs stay in the result text instead of replacing catalog data with an image', async () => {
  axios.get = async () => ({ status: 200, data: { data: { items: [{ title: 'Example', poster_url: 'https://cdn.test/poster.jpg' }] } } });
  const ctx = context(['/moviebox/home']);
  await tools.runGenericCommand(ctx);
  const result = ctx.socket.sent.at(-1).content;
  assert.match(result.text, /Example/);
  assert.equal(result.image, undefined);
});

test('completed AI-video status results are sent as a video attachment', async () => {
  axios.get = async () => ({ status: 200, data: { status: 'completed', video_url: 'https://cdn.test/generated.mp4' } });
  const ctx = context(['/aivideo/status', 'id=job-123'], '10000000002');
  await tools.runGenericCommand(ctx);
  assert.deepEqual(ctx.socket.sent.at(-1).content.video, { url: 'https://cdn.test/generated.mp4' });
});
