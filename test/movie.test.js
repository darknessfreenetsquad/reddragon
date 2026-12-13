'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const movie = require('../plugins/movie');

const originalGet = axios.get;
after(() => {
  axios.get = originalGet;
  delete process.env.DFS_API_BASE_URL;
  delete process.env.DFS_API_TOKEN;
});

function context(args = ['Dune']) {
  return {
    args,
    from: '12345678901@s.whatsapp.net',
    msg: { key: { remoteJid: '12345678901@s.whatsapp.net' } },
    socket: { sent: [], async sendMessage(to, message, options) { this.sent.push({ to, message, options }); } }
  };
}

test('movie command explains server-side configuration without exposing a bot-side key', async () => {
  const ctx = context([]);
  await movie.run(ctx);
  assert.match(ctx.socket.sent[0].message.text, /configured on the DFS API server/);
});

test('movie search uses the DFS route and returns official title links', async () => {
  process.env.DFS_API_BASE_URL = 'https://dfs.test';
  let request;
  axios.get = async (url, options) => {
    request = { url, options };
    return { status: 200, data: { results: [{ id: 438631, mediaType: 'movie', title: 'Dune', releaseDate: '2021-10-22', rating: 8.1, overview: 'A desert adventure.' }] } };
  };
  const result = await movie.searchMovies('Dune');
  assert.equal(request.url, 'https://dfs.test/api/v1/movies');
  assert.equal(request.options.params.q, 'Dune');
  assert.equal(request.options.headers.Authorization, undefined);
  assert.equal(result[0].id, 438631);

  const ctx = context();
  await movie.run(ctx);
  await new Promise(resolve => setTimeout(resolve, 25));
  assert.ok(ctx.socket.sent.some(item => item.message.text?.includes('Searching movies')));
  assert.ok(ctx.socket.sent.some(item => item.message.text?.includes('themoviedb.org/movie/438631')));
});
