'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const button = require('../plugins/button');
const menu = require('../plugins/menu');
const { loadPlugins } = require('../plugin-loader');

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

test('menu opens a native WhatsApp category picker with live command counts', async () => {
  const ctx = context();
  await menu.run(ctx);
  const picker = ctx.socket.sent.find(message => Array.isArray(message.sections));
  assert.ok(picker, 'menu must send a native list picker, not plain text');
  assert.equal(picker.title, 'Next Page');
  assert.equal(picker.buttonText, 'Select');
  assert.match(picker.text, /RED XMD/);
  assert.match(picker.text, /Choose a command category/);
  const rows = picker.sections[0].rows;
  assert.ok(rows.length > 1);
  assert.ok(rows.some(row => row.title === 'DOWNLOADER'));
  assert.ok(rows.every(row => /There are \d+ commands/.test(row.description) || row.title === 'NEXT PAGE →'));
  assert.ok(rows.every(row => row.rowId.startsWith('.menu ')));
});

test('selecting a category shows its real commands and a back-to-categories row', async () => {
  const ctx = context({ args: ['category', 'DOWNLOADER'] });
  await menu.run(ctx);
  const picker = ctx.socket.sent.find(message => Array.isArray(message.sections));
  assert.ok(picker);
  assert.equal(picker.title, 'DOWNLOADER');
  const rows = picker.sections[0].rows;
  assert.ok(rows.some(row => row.rowId === '.download'));
  assert.ok(rows.some(row => row.rowId === '.movie'));
  assert.equal(rows.at(-1).rowId, '.menu');
});

test('category pagination uses the configured command prefix', async () => {
  const ctx = context({ args: ['page', '2'], prefix: '!' });
  await menu.run(ctx);
  const picker = ctx.socket.sent.find(message => Array.isArray(message.sections));
  assert.ok(picker);
  assert.ok(picker.sections[0].rows.every(row => row.rowId.startsWith('!menu ')));
});
