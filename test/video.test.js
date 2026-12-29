'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const ytsearch = require('../plugins/ytsearch');
const { loadPlugins } = require('../plugin-loader');

function context(command, args = []) {
  return {
    command,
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

test('`.video` and `.ytsearch` resolve to the exact same YouTube search plugin', () => {
  const registry = loadPlugins();
  assert.deepEqual(ytsearch.commands, ['ytsearch', 'video']);
  assert.equal(registry.get('video'), registry.get('ytsearch'));
});

test('`.video` uses its own command name in the shared YouTube usage help', async () => {
  const ctx = context('video');
  await ytsearch.run(ctx);
  const text = ctx.socket.sent.at(-1).message.text;
  assert.match(text, /Usage: \.video <search words>/);
  assert.match(text, /Example: \.video amapiano 2026/);
});

test('`.ytsearch` retains the original usage help through the shared plugin', async () => {
  const ctx = context('ytsearch');
  await ytsearch.run(ctx);
  const text = ctx.socket.sent.at(-1).message.text;
  assert.match(text, /Usage: \.ytsearch <search words>/);
  assert.match(text, /Example: \.ytsearch amapiano 2026/);
});
