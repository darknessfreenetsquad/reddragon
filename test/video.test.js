'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const video = require('../plugins/video');
const ytsearch = require('../plugins/ytsearch');
const { loadPlugins } = require('../plugin-loader');

const originalGet = axios.get;
const originalLakiyaKey = process.env.LAKIYA_API_KEY;
const originalLaksiduKey = process.env.LAKSIDU_API_KEY;
after(() => {
  axios.get = originalGet;
  if (originalLakiyaKey === undefined) delete process.env.LAKIYA_API_KEY;
  else process.env.LAKIYA_API_KEY = originalLakiyaKey;
  if (originalLaksiduKey === undefined) delete process.env.LAKSIDU_API_KEY;
  else process.env.LAKSIDU_API_KEY = originalLaksiduKey;
});

function context(args = []) {
  return {
    args,
    from: '12345678901@s.whatsapp.net',
    msg: { key: { remoteJid: '12345678901@s.whatsapp.net', id: 'test-message' } },
    footer: '© Red Dragon DFS',
    socket: {
      sent: [],
      async sendMessage(to, message, options) { this.sent.push({ to, message, options }); }
    }
  };
}

test('`.video` is a unique command and does not replace or alias `.ytsearch`', () => {
  const registry = loadPlugins();
  assert.ok(registry.has('video'));
  assert.ok(registry.has('ytsearch'));
  assert.deepEqual(video.commands, ['video']);
  assert.deepEqual(ytsearch.commands, ['ytsearch']);
  assert.notEqual(registry.get('video'), registry.get('ytsearch'));
});

test('`.video` explains its search usage when no title is supplied', async () => {
  const ctx = context();
  await video.run(ctx);
  assert.match(ctx.socket.sent.at(-1).message.text, /Usage: \.video <movie or show title>/);
});

test('`.video` calls the documented Laksidu search endpoint with its key and query parameters', async () => {
  process.env.LAKIYA_API_KEY = 'test-personal-key';
  delete process.env.LAKSIDU_API_KEY;
  let request;
  axios.get = async (url, options) => {
    request = { url, options };
    return {
      status: 200,
      data: { status: true, data: { results: [
        { title: 'Wednesday', year: 2022, type: 'TV Series', url: 'https://themoviebox.xyz/detail/wednesday-test', overview: 'A mystery series.' },
        { title: 'Wednesday', year: 2022, type: 'TV Series', url: 'https://themoviebox.xyz/detail/wednesday-test', overview: 'Duplicate.' },
        { title: 'Dune', year: 2021, url: 'https://themoviebox.xyz/detail/dune-test' }
      ] } }
    };
  };
  const ctx = context(['Wednesday']);
  await video.run(ctx);

  assert.equal(request.url, 'https://api.laksidu.site/themoviebox/search');
  assert.deepEqual(request.options.params, { query: 'Wednesday', page: 1, type: 'all' });
  assert.deepEqual(request.options.headers, { 'x-api-key': 'test-personal-key' });
  assert.equal(request.options.timeout, 12000);
  const text = ctx.socket.sent.at(-1).message.text;
  assert.match(text, /THEMOVIEBOX VIDEO SEARCH/);
  assert.match(text, /Wednesday/);
  assert.match(text, /Dune/);
  assert.equal((text.match(/Wednesday/g) || []).length, 1, 'duplicate provider results should appear only once');
  assert.match(text, /themoviebox\.xyz\/detail\/wednesday-test/);
});

test('`.video` explains how to configure the required personal API key', async () => {
  delete process.env.LAKIYA_API_KEY;
  delete process.env.LAKSIDU_API_KEY;
  const ctx = context(['Wednesday']);
  await video.run(ctx);
  assert.match(ctx.socket.sent.at(-1).message.text, /Set LAKIYA_API_KEY/);
  assert.doesNotMatch(ctx.socket.sent.at(-1).message.text, /test-personal-key/);
});
