'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const plugin = require('../plugins/music');

const originalGet = axios.get;
const originalPost = axios.post;
const originalDfsBase = process.env.DFS_API_BASE_URL;
const originalDfsToken = process.env.DFS_API_TOKEN;
process.env.DFS_API_BASE_URL = 'https://dfs.test';
process.env.DFS_API_TOKEN = 'dfs-test-token';
after(() => {
  axios.get = originalGet;
  axios.post = originalPost;
  if (originalDfsBase === undefined) delete process.env.DFS_API_BASE_URL;
  else process.env.DFS_API_BASE_URL = originalDfsBase;
  if (originalDfsToken === undefined) delete process.env.DFS_API_TOKEN;
  else process.env.DFS_API_TOKEN = originalDfsToken;
  for (const key of ['SOUNDCLOUD_CLIENT_ID', 'SOUNDCLOUD_CLIENT_SECRET', 'JAMENDO_CLIENT_ID', 'SPOTIFY_CLIENT_ID', 'SPOTIFY_CLIENT_SECRET', 'APPLE_MUSIC_DEVELOPER_TOKEN']) delete process.env[key];
});

function context(command = 'music', args = ['test', 'song']) {
  return {
    socket: { sent: [], async sendMessage(to, message, options) { this.sent.push({ to, message, options }); } },
    from: '12345678901@s.whatsapp.net',
    msg: { key: { remoteJid: '12345678901@s.whatsapp.net' } },
    command,
    args,
    prefix: '.',
    footer: 'footer'
  };
}

function track(overrides = {}) {
  return { id: 'track-123', title: 'Test Song', user: { name: 'Test Artist' }, duration: 187, permalink: '/test-artist/test-song', ...overrides };
}

test('music search uses the protected DFS route and never exposes raw media URLs', async () => {
  let request;
  axios.get = async (url, options) => {
    request = { url, options };
    return { status: 200, data: { items: [{ provider: 'audius', id: 'track-123', title: 'Test Song', artist: 'Test Artist', duration: 187, url: 'https://audius.co/test-artist/test-song', mediaToken: 'short-lived-token', audioUrl: 'https://provider.test/raw.mp3' }], failures: [] } };
  };
  const result = await plugin.searchMusic('test song', 'audius');
  assert.equal(request.url, 'https://dfs.test/api/v1/bot/music/search');
  assert.deepEqual(request.options.params, { q: 'test song', provider: 'audius' });
  assert.equal(request.options.headers.Authorization, 'Bearer dfs-test-token');
  assert.equal(result.items[0].url, 'https://audius.co/test-artist/test-song');
  assert.equal(result.items[0].mediaToken, 'short-lived-token');
  assert.equal(result.items[0].audioUrl, null);
});

test('music stream downloads audio only through the protected DFS route', async () => {
  let request;
  axios.get = async (url, options) => {
    request = { url, options };
    return { status: 200, headers: { 'content-type': 'audio/mpeg' }, data: Buffer.from('fake-mp3-audio') };
  };
  const buffer = await plugin.downloadAudio({ mediaToken: 'short-lived-token' });
  assert.equal(request.url, 'https://dfs.test/api/v1/bot/music/stream');
  assert.deepEqual(request.options.params, { token: 'short-lived-token' });
  assert.equal(request.options.headers.Authorization, 'Bearer dfs-test-token');
  assert.ok(Buffer.isBuffer(buffer));
  assert.equal(buffer.toString(), 'fake-mp3-audio');
});

test('all five providers are registered and old YouTube aliases are absent', () => {
  assert.deepEqual(plugin.commands, ['music', 'audius', 'soundcloud', 'jamendo', 'spotify', 'applemusic', 'musicaudio', 'musicdoc']);
  for (const alias of ['video', 'yta', 'ytv', 'ytmp3', 'ytmp4', 'play3', 'song2']) assert.equal(plugin.commands.includes(alias), false, alias);
  assert.deepEqual(plugin.PROVIDER_ORDER, ['audius', 'soundcloud', 'jamendo', 'spotify', 'applemusic']);
});

test('.music offers MP3 audio and document actions for an Audius result', async () => {
  axios.get = async (url, options = {}) => {
    if (url.endsWith('/api/v1/bot/music/search')) return { status: 200, data: { items: [{ provider: 'audius', id: 'track-123', title: 'Test Song', artist: 'Test Artist', duration: 187, url: 'https://audius.co/test-artist/test-song', mediaToken: 'audius-media-token', preview: false }], failures: [] } };
    if (url.endsWith('/api/v1/bot/music/stream')) return { status: 200, data: Buffer.from('fake-mp3-audio') };
    throw new Error(`Unexpected DFS request ${url} ${JSON.stringify(options.params || {})}`);
  };
  const search = context('music');
  await plugin.run(search);
  const choice = search.socket.sent.find(item => item.message.interactiveButtons)?.message;
  assert.equal(choice.interactiveButtons.length, 2);
  const documentAction = JSON.parse(choice.interactiveButtons[1].buttonParamsJson).id;
  assert.match(documentAction, /^\.musicdoc /);
  const token = documentAction.split(' ')[1];

  const document = context('musicdoc', [token]);
  await plugin.run(document);
  const message = document.socket.sent.at(-1).message;
  assert.ok(Buffer.isBuffer(message.document));
  assert.equal(message.mimetype, 'audio/mpeg');
  assert.equal(message.fileName, 'Test-Song.mp3');
});

test('.music offers the same format choices for Jamendo fallback results', async () => {
  const calls = [];
  axios.get = async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/api/v1/bot/music/search')) return { status: 200, data: { items: [{ provider: 'jamendo', id: 'jam-9', title: 'Jam Song', artist: 'Jam Artist', duration: 200, url: 'https://www.jamendo.com/track/jam-9', mediaToken: 'jamendo-media-token', preview: false }], failures: [] } };
    if (url.endsWith('/api/v1/bot/music/stream')) return { status: 200, data: Buffer.from('jamendo-audio') };
    throw new Error(`Unexpected DFS request ${url}`);
  };
  const search = context('music');
  await plugin.run(search);
  const choice = search.socket.sent.find(item => item.message.interactiveButtons)?.message;
  assert.equal(choice.interactiveButtons.length, 2);
  const documentAction = JSON.parse(choice.interactiveButtons[1].buttonParamsJson).id;
  const document = context('musicdoc', [documentAction.split(' ')[1]]);
  await plugin.run(document);
  const message = document.socket.sent.at(-1).message;
  assert.ok(Buffer.isBuffer(message.document));
  assert.equal(message.fileName, 'Jam-Song.mp3');
  assert.match(message.caption, /JAMENDO/);
  assert.match(message.caption, /Jam Song/);
  assert.ok(calls.some(call => call.url.endsWith('/api/v1/bot/music/search')));
});

test('Spotify search result is returned by the DFS route when no preview exists', async () => {
  axios.get = async (url, options) => {
    assert.equal(url, 'https://dfs.test/api/v1/bot/music/search');
    assert.equal(options.params.q, 'Spotify Song');
    assert.equal(options.params.provider, 'spotify');
    return { status: 200, data: { items: [{ provider: 'spotify', id: 'sp-1', title: 'Spotify Song', artist: 'Spotify Artist', duration: 180, url: 'https://open.spotify.com/track/sp-1', mediaToken: null, preview: false }], failures: [] } };
  };
  const ctx = context('spotify', ['Spotify', 'Song']);
  await plugin.run(ctx);
  const message = ctx.socket.sent.at(-1).message;
  assert.match(message.text, /MUSIC LINK/);
  assert.match(message.text, /Spotify Song/);
  assert.match(message.text, /https:\/\/open\.spotify\.com\/track\/sp-1/);
});

test('Apple Music command uses the DFS provider route rather than calling Apple directly', async () => {
  let request;
  axios.get = async (url, options = {}) => {
    request = { url, options };
    return { status: 200, data: { items: [{ provider: 'applemusic', id: 'apple-1', title: 'Apple Song', artist: 'Apple Artist', url: 'https://music.apple.com/us/song/apple-1', mediaToken: null }], failures: [] } };
  };
  const command = context('applemusic', ['Apple', 'Song']);
  await plugin.run(command);
  assert.equal(request.url, 'https://dfs.test/api/v1/bot/music/search');
  assert.equal(request.options.params.provider, 'applemusic');
  assert.equal(request.options.headers.Authorization, 'Bearer dfs-test-token');
  assert.match(command.socket.sent.at(-1).message.text, /Apple Song/);
});
