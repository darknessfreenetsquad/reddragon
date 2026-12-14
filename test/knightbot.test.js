'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const song = require('../plugins/song-knightbot');

function ctx(command, args = []) {
  return {
    socket: { sent: [], async sendMessage(to, message) { this.sent.push(message); } },
    from: '12345678901@s.whatsapp.net',
    msg: { key: { remoteJid: '12345678901@s.whatsapp.net' } },
    command,
    args,
    footer: 'footer'
  };
}

test('Knightbot remains assigned only to the .song command', () => {
  assert.deepEqual(song.commands, ['song']);
});

test('Knightbot song command explains usage without making a network request', async () => {
  const command = ctx('song');
  await song.run(command);
  assert.match(command.socket.sent[0].text, /Usage: .song/);
  assert.match(command.socket.sent[0].text, /Knightbot API/);
});

test('song API honors MEDIA_API_URL fallback and KNIGHT_API_URL override', async () => {
  const axios = require('axios');
  const originalGet = axios.get;
  const env = {
    KNIGHT_API_URL: process.env.KNIGHT_API_URL,
    MEDIA_API_URL: process.env.MEDIA_API_URL,
    KNIGHT_API_KEY: process.env.KNIGHT_API_KEY
  };
  const settingsPath = require.resolve('../settings');
  const apiPath = require.resolve('../lib/api');
  let request;
  try {
    delete process.env.KNIGHT_API_URL;
    process.env.MEDIA_API_URL = 'http://127.0.0.1:8765/';
    process.env.KNIGHT_API_KEY = 'local-test-key';
    delete require.cache[settingsPath];
    delete require.cache[apiPath];
    let api = require('../lib/api');
    assert.equal(api.knightBase(), 'http://127.0.0.1:8765');

    axios.get = async (url, options) => {
      request = { url, options };
      return { status: 200, data: { success: true, result: { download: 'https://cdn.example.test/song.mp3', title: 'Test Song' } } };
    };
    await api.knightSongDownload('https://youtu.be/ABCDEFGHIJK', 1);
    assert.equal(request.url, 'http://127.0.0.1:8765/api/download/ytaudio');
    assert.deepEqual(request.options.params, {
      apikey: 'local-test-key',
      format: '128kbps',
      url: 'https://youtu.be/ABCDEFGHIJK'
    });

    process.env.KNIGHT_API_URL = 'http://knight-override.test:9000/';
    delete require.cache[settingsPath];
    delete require.cache[apiPath];
    api = require('../lib/api');
    assert.equal(api.knightBase(), 'http://knight-override.test:9000');
  } finally {
    axios.get = originalGet;
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    delete require.cache[settingsPath];
    delete require.cache[apiPath];
  }
});
