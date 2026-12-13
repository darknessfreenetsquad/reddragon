'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const games = require('../plugins/games');
const social = require('../plugins/social-downloaders');
const universal = require('../plugins/download');
const ytv1 = require('../plugins/ytv1');
const ytv2 = require('../plugins/ytv2');
const youtubeInspect = require('../plugins/youtube-inspect');
const ytsearch = require('../plugins/ytsearch');
const play = require('../plugins/play');
const song = require('../plugins/song-knightbot');
const img = require('../plugins/img');
const converter = require('../plugins/converter');
const { loadPlugins } = require('../plugin-loader');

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
});

function ctx(command, args = []) {
  let userConfig = {};
  return {
    socket: { sent: [], async sendMessage(to, message, options) { this.sent.push(message); } },
    from: '12345678901@s.whatsapp.net',
    msg: { key: { remoteJid: '12345678901@s.whatsapp.net' } },
    command, args, prefix: '.', footer: '© Red Dragon DFS', botName: 'Red Mini', ownerNumber: 'Not configured', getUptime: () => 12,
    async getUserConfig() { return userConfig; },
    async setUserConfig(next) { userConfig = next; }
  };
}

function mockGet(resolver) {
  const calls = [];
  axios.get = async (url, options = {}) => {
    calls.push({ url, options });
    const result = resolver(url, options);
    return { status: 200, headers: {}, ...result };
  };
  return calls;
}

function inspection(platform) {
  return { success: true, platform, canonicalUrl: `https://${platform}.test/clip`, title: 'Sample title', metadata: { available: true }, mediaDownload: { available: false, message: 'No authorized media-download provider is configured.' } };
}

test('plugin loader exposes existing bot commands and social aliases without legacy removals', () => {
  const registry = loadPlugins();
  for (const command of ['play', 'song', 'music', 'audius', 'soundcloud', 'jamendo', 'spotify', 'applemusic', 'anime2', 'ytvideo', 'ytaudio', 'ytv1', 'ytv2', 'add', 'kick', 'kickall', 'groupstatus', 'tgstickers', 'mute', 'open', 'adddescription', 'addstgroup', 'addstchannel', 'vv', 'converctor', 'converter', 'to-url', 'to-doc', 'to-music', 'to-sticker', 'update', 'statusview', 'download', 'movie', 'movies', 'truth', 'dare', 'rps', 'fb', 'facebook', 'instagram', 'ig', 'tiktok', 'tt', 'twitter', 'tw', 'pinterest', 'pin', 'reddit', 'rd', 'imagetheme', 'setimage']) {
    assert.ok(registry.has(command), command);
  }
  for (const command of ['video', 'ytmp3', 'ytmp4', 'ytmpdoc', 'yta', 'ytv', 'play3', 'song2']) assert.equal(registry.has(command), false, `${command} should be absent`);
  assert.ok(registry.has('menu'), 'existing menu plugin remains available');
});

test('games keep compact formatting and validate RPS input', async () => {
  const truth = ctx('truth'); await games.run(truth);
  assert.match(truth.socket.sent[0].text, /𝙍𝙀𝘿 𝙓𝙈𝘿/);
  const rps = ctx('rps', ['invalid']); await games.run(rps);
  assert.match(rps.socket.sent.at(-1).text, /Choose: rock/);
});

test('every registered plugin command has a safe local usage response', async () => {
  const registry = loadPlugins();
  const get = axios.get;
  axios.get = async () => ({ status: 503, data: { success: false, error: 'Offline in usage test.' } });
  try {
    for (const command of registry.keys()) {
      const commandContext = ctx(command);
      await registry.get(command).run(commandContext);
      assert.ok(commandContext.socket.sent.length > 0, `${command} produced no response`);
    }
  } finally {
    axios.get = get;
  }
});

test('social aliases and universal download use only the public DFS inspection route', async () => {
  const calls = mockGet(url => {
    assert.equal(url, 'https://dfs.test/api/v1/download/inspect');
    return { data: inspection('facebook') };
  });
  assert.deepEqual(social.commands, ['fb', 'facebook', 'instagram', 'ig', 'tiktok', 'tt', 'twitter', 'tw', 'pinterest', 'pin', 'reddit', 'rd']);
  const command = ctx('facebook', ['https://www.facebook.com/watch?v=1']);
  await social.run(command);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.params.url, 'https://www.facebook.com/watch?v=1');
  assert.match(command.socket.sent.at(-1).text, /LINK INSPECTION/);
  assert.match(command.socket.sent.at(-1).text, /No authorized media-download provider/);
  assert.doesNotMatch(command.socket.sent.at(-1).text, /download complete/i);

  const universalContext = ctx('download', ['https://www.facebook.com/watch?v=1']);
  await universal.run(universalContext);
  assert.equal(calls.length, 2);
  assert.match(universalContext.socket.sent.at(-1).text, /LINK INSPECTION/);
});

test('social plugin rejects a URL belonging to a different platform', async () => {
  mockGet(() => ({ data: inspection('facebook') }));
  const command = ctx('instagram', ['https://www.instagram.com/reel/example/']);
  await social.run(command);
  assert.match(command.socket.sent.at(-1).text, /INSPECTION FAILED/);
  assert.match(command.socket.sent.at(-1).text, /not instagram/i);
});

test('YouTube command aliases call DFS inspection and never emit video media', async () => {
  const calls = mockGet(() => ({ data: inspection('youtube') }));
  for (const [plugin, commandName] of [[ytv1, 'ytv1'], [ytv2, 'ytv2'], [youtubeInspect, 'ytvideo'], [youtubeInspect, 'ytaudio']]) {
    const command = ctx(commandName, ['https://youtu.be/abcdefghijk']);
    await plugin.run(command);
    const text = command.socket.sent.at(-1).text;
    assert.match(text, /INFO|INSPECTION/);
    assert.match(text, /No authorized media-download provider|documented API/);
  }
  assert.equal(calls.length, 4);
  assert.ok(calls.every(call => call.url.endsWith('/api/v1/download/inspect')));
});

test('.ytsearch uses the protected YouTube Data API metadata route', async () => {
  const calls = mockGet(url => {
    assert.equal(url, 'https://dfs.test/api/v1/bot/youtube/search');
    return { data: { success: true, results: [{ title: 'Search Result', author: { name: 'Test Channel' }, url: 'https://youtube.test/watch?v=1', thumbnail: 'https://youtube.test/thumb.jpg' }] } };
  });
  const command = ctx('ytsearch', ['South', 'African', 'jazz']);
  await ytsearch.run(command);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.params.q, 'South African jazz');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer dfs-test-token');
  assert.match(command.socket.sent.at(-1).caption, /media downloads are unavailable/i);
});

test('.play and .song use the protected DFS music search route', async () => {
  const calls = mockGet(url => {
    assert.equal(url, 'https://dfs.test/api/v1/bot/music/search');
    return { data: { success: true, items: [{ provider: 'audius', title: 'Test Song', artist: 'Test Artist', duration: 180, url: 'https://audius.co/artist/song', mediaToken: 'short-lived-token' }], failures: [] } };
  });
  for (const [plugin, commandName] of [[play, 'play'], [song, 'song']]) {
    const command = ctx(commandName, ['Test', 'Song']);
    await plugin.run(command);
    assert.ok(command.socket.sent.some(message => message.interactiveButtons));
  }
  assert.equal(calls.length, 2);
  assert.ok(calls.every(call => call.options.params.provider === 'audius'));
  assert.ok(calls.every(call => call.options.headers.Authorization === 'Bearer dfs-test-token'));
});

test('.img uses Google CSE through DFS and labels Wikimedia fallback accurately', async () => {
  const calls = [];
  axios.get = async (url, options = {}) => {
    calls.push({ url, options });
    if (url.endsWith('/api/v1/bot/images/search')) {
      return { status: 503, data: { code: 'GOOGLE_IMAGE_SEARCH_NOT_CONFIGURED', error: 'not configured' } };
    }
    if (url.endsWith('/api/v1/images/search')) {
      return { status: 200, data: { success: true, source: 'Wikimedia Commons', results: [{ title: 'Nature', imageUrl: 'https://commons.test/nature.jpg', sourceUrl: 'https://commons.test/file' }] } };
    }
    throw new Error(`Unexpected request ${url}`);
  };
  const result = await img.searchImages('nature', 1);
  assert.equal(result.source, 'Wikimedia Commons');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.headers.Authorization, 'Bearer dfs-test-token');
  assert.equal(calls[1].options.headers.Authorization, undefined);
});

test('converter upload posts binary bytes to the protected DFS upload route', async () => {
  let request;
  axios.post = async (url, data, options) => {
    request = { url, data, options };
    return { status: 200, data: { success: true, url: 'https://files.test/upload.bin', source: 'Catbox' } };
  };
  const media = { buffer: Buffer.from('media-bytes'), fileName: 'upload.bin', mime: 'application/octet-stream' };
  const url = await converter.uploadToUrl(media);
  assert.equal(url, 'https://files.test/upload.bin');
  assert.equal(request.url, 'https://dfs.test/api/v1/bot/upload');
  assert.deepEqual(request.data, media.buffer);
  assert.equal(request.options.headers.Authorization, 'Bearer dfs-test-token');
  assert.equal(request.options.headers['X-File-Mime'], media.mime);
});
