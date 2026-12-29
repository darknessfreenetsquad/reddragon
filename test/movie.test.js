'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const movie = require('../plugins/movie');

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
    command: 'movie',
    senderNumber: '12345678901',
    from: '12345678901@s.whatsapp.net',
    msg: { key: { remoteJid: '12345678901@s.whatsapp.net', id: 'test-message' } },
    footer: '© Red Dragon DFS',
    socket: {
      sent: [],
      async sendMessage(to, message, options) {
        const key = { id: `bot-message-${this.sent.length + 1}` };
        this.sent.push({ to, message, options, key });
        return { key };
      }
    }
  };
}

test('movie commands require an API key and show search/download usage', async () => {
  delete process.env.LAKIYA_API_KEY;
  delete process.env.LAKSIDU_API_KEY;
  const ctx = context();
  await movie.run(ctx);
  assert.match(ctx.socket.sent.at(-1).message.text, /Usage: \.movies <movie or show title>/);

  const search = context(['Dune']);
  await movie.run(search);
  assert.match(search.socket.sent.at(-1).message.text, /Set LAKIYA_API_KEY/);
});

test('movie search uses documented Lakiya query parameters and formats distinct results', async () => {
  process.env.LAKIYA_API_KEY = 'test-key';
  delete process.env.LAKSIDU_API_KEY;
  let request;
  axios.get = async (url, options) => {
    request = { url, options };
    return { status: 200, data: { status: true, data: { results: [
      { id: 'abc', title: 'Dune', year: 2021, type: 'movie', url: 'https://themoviebox.xyz/detail/dune-abc' },
      { id: 'abc', title: 'Dune', year: 2021, type: 'movie', url: 'https://themoviebox.xyz/detail/dune-abc' },
      { id: 'xyz', title: 'Dune Part Two', year: 2024, type: 'movie', url: 'https://themoviebox.xyz/detail/dune-xyz' }
    ] } } };
  };
  const ctx = context(['Dune']);
  await movie.run(ctx);

  assert.equal(request.url, 'https://api.laksidu.site/themoviebox/search');
  assert.deepEqual(request.options.params, { query: 'Dune', page: 1, type: 'all' });
  assert.deepEqual(request.options.headers, { 'x-api-key': 'test-key' });
  assert.equal(request.options.timeout, 12000);
  const text = ctx.socket.sent.at(-1).message.text;
  assert.match(text, /LAKIYA MOVIE SEARCH/);
  assert.match(text, /Dune Part Two/);
  assert.equal((text.match(/Dune\*/g) || []).length, 1, 'duplicate search entries should be omitted');
  assert.match(text, /\.movies dl <detail link>/);
});

test('movie download sends exact API parameters and returns media into the chat', async () => {
  process.env.LAKIYA_API_KEY = 'test-key';
  let request;
  axios.get = async (url, options) => {
    request = { url, options };
    return { status: 200, data: { status: true, data: { downloadUrl: 'https://cdn.test/dune.mp4' } } };
  };
  const ctx = context(['dl', 'https://themoviebox.xyz/detail/dune-abc', '1', '1', '720p', 'abc']);
  await movie.run(ctx);

  assert.equal(request.url, 'https://api.laksidu.site/themoviebox/dl');
  assert.deepEqual(request.options.params, {
    url: 'https://themoviebox.xyz/detail/dune-abc',
    se: '1',
    ep: '1',
    quality: '720p',
    id: 'abc'
  });
  assert.deepEqual(request.options.headers, { 'x-api-key': 'test-key' });
  const sent = ctx.socket.sent.at(-1).message;
  assert.equal(sent.video.url, 'https://cdn.test/dune.mp4');
  assert.match(sent.caption, /MOVIE DOWNLOAD/);
});

test('movie download reports simple reply mode and advanced required parameters', async () => {
  const ctx = context(['dl', 'https://themoviebox.xyz/detail/dune-abc', '1', '1']);
  await movie.run(ctx);
  assert.match(ctx.socket.sent.at(-1).message.text, /url, se, ep, quality, and id/);
});

test('one-link movie download waits for a quoted reply 1 and uses the default API values', async () => {
  process.env.LAKIYA_API_KEY = 'test-key';
  let request;
  axios.get = async (url, options) => {
    request = { url, options };
    return { status: 200, data: { status: true, data: { downloadUrl: 'https://cdn.test/default.mp4' } } };
  };
  const start = context(['dl', 'https://themoviebox.xyz/detail/dune-abc']);
  await movie.run(start);
  const prompt = start.socket.sent.at(-1);
  assert.match(prompt.message.text, /1\. Best\/default download/);
  assert.match(prompt.message.text, /Reply to this exact message with `1`/);
  assert.equal(request, undefined, 'the API download starts only after the reply');

  const reply = {
    key: { remoteJid: start.from, participant: start.from },
    message: { extendedTextMessage: { text: '1', contextInfo: { stanzaId: prompt.key.id } } }
  };
  const handled = await movie.handleMovieReply({
    socket: start.socket,
    from: start.from,
    msg: reply,
    senderNumber: start.senderNumber,
    footer: start.footer,
    number: '1'
  });

  assert.equal(handled, true);
  assert.equal(request.url, 'https://api.laksidu.site/themoviebox/dl');
  assert.deepEqual(request.options.params, {
    url: 'https://themoviebox.xyz/detail/dune-abc',
    se: '1',
    ep: '1',
    quality: '720p',
    id: '1'
  });
  assert.equal(start.socket.sent.at(-1).message.video.url, 'https://cdn.test/default.mp4');
});

test('movie reply mode ignores numbers that do not quote its prompt', async () => {
  const handled = await movie.handleMovieReply({
    socket: context().socket,
    from: '12345678901@s.whatsapp.net',
    msg: { message: { conversation: '1' } },
    senderNumber: '12345678901',
    number: '1'
  });
  assert.equal(handled, false);
});
