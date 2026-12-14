'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const plugin = require('../plugins/music');

const originalGet = axios.get;
const originalPost = axios.post;
after(() => {
  axios.get = originalGet;
  axios.post = originalPost;
  for (const key of ['SOUNDCLOUD_CLIENT_ID', 'SOUNDCLOUD_CLIENT_SECRET', 'JAMENDO_CLIENT_ID', 'SPOTIFY_CLIENT_ID', 'SPOTIFY_CLIENT_SECRET', 'APPLE_MUSIC_DEVELOPER_TOKEN']) delete process.env[key];
});

function context(command = 'music', args = ['test', 'song'], userConfig = {}) {
  return {
    socket: { sent: [], async sendMessage(to, message, options) { this.sent.push({ to, message, options }); } },
    from: '12345678901@s.whatsapp.net',
    msg: { key: { remoteJid: '12345678901@s.whatsapp.net' } },
    command,
    args,
    prefix: '.',
    footer: 'footer',
    async getUserConfig() { return userConfig; }
  };
}

function track(overrides = {}) {
  return { id: 'track-123', title: 'Test Song', user: { name: 'Test Artist' }, duration: 187, permalink: '/test-artist/test-song', ...overrides };
}

test('Audius search maps the public result and clickable source URL', async () => {
  let request;
  axios.get = async (url, options) => {
    request = { url, options };
    return { data: { data: [track()] } };
  };
  const result = await plugin.searchAudius('test song');
  assert.equal(request.url, 'https://api.audius.co/v1/tracks/search');
  assert.deepEqual(request.options.params, { query: 'test song', limit: 1 });
  assert.equal(result.url, 'https://audius.co/test-artist/test-song');
  assert.equal(result.audioUrl, 'https://api.audius.co/v1/tracks/track-123/stream');
});

test('Audius search accepts the live track_id response field', async () => {
  axios.get = async () => ({ data: { data: [{ track_id: 880254, title: 'Live Track', user: { name: 'Artist' } }] } });
  const result = await plugin.searchAudius('live track');
  assert.equal(result.id, '880254');
  assert.equal(result.audioUrl, 'https://api.audius.co/v1/tracks/880254/stream');
});

test('all five providers are registered and old YouTube aliases are absent', () => {
  assert.deepEqual(plugin.commands, ['music', 'audius', 'soundcloud', 'jamendo', 'spotify', 'applemusic', 'musicaudio', 'musicdoc']);
  for (const alias of ['video', 'yta', 'ytv', 'ytmp3', 'ytmp4', 'play3', 'song2']) assert.equal(plugin.commands.includes(alias), false, alias);
  assert.deepEqual(plugin.PROVIDER_ORDER, ['audius', 'soundcloud', 'jamendo', 'spotify', 'applemusic']);
});

test('.music offers MP3 audio and document actions for an Audius result', async () => {
  axios.get = async url => url.includes('/tracks/search')
    ? { data: { data: [track()] } }
    : { data: Buffer.from('fake-mp3-audio') };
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
  process.env.JAMENDO_CLIENT_ID = 'jamendo-test';
  const calls = [];
  axios.get = async (url, options) => {
    calls.push({ url, options });
    if (url.includes('audius.co/v1/tracks/search')) return { data: { data: [] } };
    if (url.includes('api.jamendo.com')) return { data: { results: [{ id: 'jam-9', name: 'Jam Song', artist_name: 'Jam Artist', duration: 200, shareurl: 'https://www.jamendo.com/track/jam-9', audio: 'https://cdn.jamendo.test/jam.mp3', audiodownload_allowed: true }] } };
    return { data: Buffer.from('jamendo-audio') };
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
  assert.ok(calls.some(call => call.url.includes('api.jamendo.com')));
});

test('.button off sends music audio directly without interactive format buttons', async () => {
  axios.get = async url => url.includes('/tracks/search')
    ? { data: { data: [track()] } }
    : { data: Buffer.from('direct-mp3-audio') };
  const search = context('music', ['test', 'song'], { INTERACTIVE_BUTTONS_ENABLED: false });
  await plugin.run(search);
  const message = search.socket.sent.find(item => item.message.audio)?.message;
  assert.ok(Buffer.isBuffer(message.audio));
  assert.match(message.caption, /MUSIC AUDIO/);
  assert.equal(search.socket.sent.some(item => item.message.interactiveButtons), false);
});

test('Spotify uses its official API and returns the track link when no preview exists', async () => {
  process.env.SPOTIFY_CLIENT_ID = 'spotify-client';
  process.env.SPOTIFY_CLIENT_SECRET = 'spotify-secret';
  axios.post = async (url, body, options) => {
    assert.equal(url, 'https://accounts.spotify.com/api/token');
    assert.match(options.headers.Authorization, /^Basic /);
    return { data: { access_token: 'spotify-token' } };
  };
  axios.get = async (url, options) => {
    assert.equal(url, 'https://api.spotify.com/v1/search');
    assert.equal(options.params.q, 'Spotify Song');
    assert.equal(options.params.type, 'track');
    assert.equal(options.headers.Authorization, 'Bearer spotify-token');
    return { data: { tracks: { items: [{
      id: 'sp-1',
      name: 'Spotify Song',
      artists: [{ name: 'Spotify Artist' }],
      duration_ms: 180000,
      external_urls: { spotify: 'https://open.spotify.com/track/sp-1' },
      album: { images: [{ url: 'https://cdn.test/spotify-cover.jpg' }] },
      preview_url: null
    }] } } };
  };
  const ctx = context('spotify', ['Spotify', 'Song']);
  await plugin.run(ctx);
  const message = ctx.socket.sent.at(-1).message;
  assert.match(message.text, /MUSIC LINK/);
  assert.match(message.text, /Spotify Song/);
  assert.match(message.text, /https:\/\/open\.spotify\.com\/track\/sp-1/);
});

test('Apple Music maps an official preview when one is returned', async () => {
  process.env.APPLE_MUSIC_DEVELOPER_TOKEN = 'apple-token';
  axios.get = async () => ({ data: { results: { songs: { data: [{ id: 'apple-1', attributes: { name: 'Apple Song', artistName: 'Apple Artist', url: 'https://music.apple.com/us/song/apple-1', previews: [{ url: 'https://cdn.apple.test/preview.m4a' }], artwork: { url: 'https://cdn.apple.test/{w}x{h}.jpg' } } }] } } } });
  const result = await plugin.searchAppleMusic('apple song');
  assert.equal(result.preview, true);
  assert.equal(result.audioUrl, 'https://cdn.apple.test/preview.m4a');
  assert.equal(result.url, 'https://music.apple.com/us/song/apple-1');
});
