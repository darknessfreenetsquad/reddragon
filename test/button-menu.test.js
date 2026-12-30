'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const button = require('../plugins/button');
const menu = require('../plugins/menu');
const { loadPlugins } = require('../plugin-loader');
const { getActiveImageTheme } = require('../lib/image-themes');

function context({ args = [], isOwner = true, initial = {}, prefix = '.' } = {}) {
  let config = { ...initial };
  const socket = {
    sent: [],
    async sendMessage(to, message) { this.sent.push(message); }
  };
  return {
    socket,
    from: '27634988678@s.whatsapp.net',
    msg: { key: { remoteJid: '27634988678@s.whatsapp.net' } },
    args,
    prefix,
    footer: '© Red Dragon DFS',
    isOwner,
    async getUserConfig() { return config; },
    async setUserConfig(next) { config = next; }
  };
}

test('button plugin is loaded and is owner-only', async () => {
  assert.ok(loadPlugins().has('button'));
  const denied = context({ args: ['off'], isOwner: false });
  await button.run(denied);
  assert.match(denied.socket.sent[0].text, /Owner only/);

  const enabled = context({ args: ['on'] });
  await button.run(enabled);
  assert.match(enabled.socket.sent[0].text, /ON/);
});

test('button toggle persists the global setting and mirrors the legacy menu key', async () => {
  const off = context({ args: ['off'] });
  await button.run(off);
  assert.equal((await off.getUserConfig()).INTERACTIVE_BUTTONS_ENABLED, false);
  assert.equal((await off.getUserConfig()).MENU_BUTTONS_ENABLED, false);

  const on = context({ args: ['on'], initial: { MENU_BUTTONS_ENABLED: false } });
  await button.run(on);
  assert.equal((await on.getUserConfig()).INTERACTIVE_BUTTONS_ENABLED, true);
  assert.equal((await on.getUserConfig()).MENU_BUTTONS_ENABLED, true);
});

test('menu sends themed artwork and one complete text catalogue without picker buttons', async () => {
  const ctx = context();
  await menu.run(ctx);
  assert.equal(ctx.socket.sent.length, 2);
  const artwork = ctx.socket.sent[0];
  const message = ctx.socket.sent[1];
  assert.ok(artwork.image, 'menu should retain its active themed image');
  assert.equal(artwork.image.url, getActiveImageTheme().menu);
  assert.equal(artwork.title, 'RED XMD MENU');
  assert.equal(artwork.interactiveButtons, undefined);
  assert.ok(message.text, 'the complete command catalogue must be plain text');
  assert.equal(message.interactiveButtons, undefined);
  assert.match(message.text, /ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs/);
  assert.match(message.text, /ɪᴍᴀɢᴇ ᴛʜᴇᴍᴇ:/);
  assert.match(message.text, /plugins loaded/);
  assert.match(message.text, /Prefix:/);
  assert.match(message.text, /ᴅᴏᴡɴʟᴏᴀᴅᴇʀs/);
  assert.match(message.text, /Pair WhatsApp: https:\/\/panel\.reddragonrsa\.com\/pair/);
});

test('menu groups only commands that are actually loaded and keeps every command reachable', () => {
  const categories = menu.getCategories();
  const loaded = loadPlugins();
  const listed = categories.flatMap(category => category.commands);
  assert.equal(new Set(listed).size, listed.length, 'commands must not be duplicated');
  assert.ok(listed.every(command => loaded.has(command)));
  assert.ok(listed.includes('menu') === false);
  const text = menu.buildTextMenu('!', getActiveImageTheme().name);
  assert.match(text, /!download|!video/);
  assert.match(text, /!help/);
});

test('menu honours the configured command prefix in its single text message', async () => {
  const ctx = context({ prefix: '!' });
  await menu.run(ctx);
  assert.match(ctx.socket.sent.at(-1).text, /!download|!video/);
  assert.match(ctx.socket.sent.at(-1).text, /Prefix: `!`/);
});
