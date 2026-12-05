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
