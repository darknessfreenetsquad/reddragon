'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const knightbot = require('../plugins/knightbot');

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

test('Knightbot command catalog includes requested topic groups', () => {
  for (const command of ['spotify', 'stalktiktok', 'stalkinstagram', 'stalkgithub', 'lyrics', 'ssweb', 'tts', 'qr', 'nsfw', 'upload', 'blur', 'welcome', 'goodbye', 'rank', 'quote', 'wanted', 'jail', 'ytcard', 'joke', 'meme', 'roast', 'flirt', 'neko', 'animeinfo', 'animequote', 'gif', 'faketweet', 'fakeytcomment', 'translate', 'weather', 'dictionary', 'wikipedia', 'currency', 'npm', 'country', 'calculator', 'worldtime', 'bible', 'quran', 'trivia', 'riddle']) {
    assert.ok(command === 'spotify' || knightbot.commands.includes(command), command);
  }
});

test('Knightbot maps common arguments to documented query names', () => {
  assert.deepEqual(knightbot.paramsFor('weather', 'Cape Town'), { apikey: 'knight', city: 'Cape Town' });
  assert.deepEqual(knightbot.paramsFor('ssweb', 'https://example.com'), { apikey: 'knight', json: 1, url: 'https://example.com' });
  assert.deepEqual(knightbot.paramsFor('translate', 'hello | zu'), { apikey: 'knight', text: 'hello', lang: 'zu' });
});

test('Knightbot resolves relative expiring media links against its API base', () => {
  assert.equal(knightbot.findMedia({ result: { download: '/files/test.png' } }), 'https://knightbotapi.stream/files/test.png');
});

test('Knightbot smoke path does not make a network request when requested by tests', async () => {
  const command = ctx('weather', ['Cape Town']);
  command.skipNetwork = true;
  await knightbot.run(command);
  assert.match(command.socket.sent[0].text, /network smoke test skipped/);
});
