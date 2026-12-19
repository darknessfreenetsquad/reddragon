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

function picker(ctx) {
  return ctx.socket.sent.find(message => Array.isArray(message.sections));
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

test('menu opens a native WhatsApp category picker with live command counts and safe row count', async () => {
  const ctx = context();
  await menu.run(ctx);
  const categoryPicker = picker(ctx);
  assert.ok(categoryPicker, 'menu must send a native list picker, not plain text');
  assert.equal(categoryPicker.title, 'RED XMD MENU');
  assert.equal(categoryPicker.buttonText, 'Select');
  assert.match(categoryPicker.text, /RED XMD/);
  assert.match(categoryPicker.text, /Choose a command category/);
  const rows = categoryPicker.sections[0].rows;
  assert.ok(rows.length > 1);
  assert.ok(rows.length <= 10, 'category picker must stay within WhatsApp\'s 10-row limit');
  assert.ok(rows.some(row => row.title === 'DOWNLOADER'));
  assert.ok(rows.every(row => /There are \d+ commands/.test(row.description) || /CATEGORIES/.test(row.title)));
  assert.ok(rows.every(row => row.rowId.startsWith('.menu ')));
});

test('selecting a category shows executable commands and a back-to-categories row', async () => {
  const ctx = context({ args: ['category', 'DOWNLOADER'] });
  await menu.run(ctx);
  const commandPicker = picker(ctx);
  assert.ok(commandPicker);
  assert.equal(commandPicker.title, 'DOWNLOADER');
  const rows = commandPicker.sections[0].rows;
  assert.ok(rows.length <= 10);
  assert.ok(rows.some(row => row.rowId === '.download'));
  assert.ok(rows.some(row => row.rowId === '.movie'));
  assert.equal(rows.at(-1).rowId, '.menu');
  assert.ok(rows.some(row => row.title === 'NEXT COMMANDS →'));
});

test('every category command is reachable over pages without exceeding the row limit', async () => {
  const downloader = menu.getCategories().find(category => category.name === 'DOWNLOADER');
  assert.ok(downloader);
  const selected = [];

  for (let page = 1; page <= Math.ceil(downloader.commands.length / 7); page += 1) {
    const ctx = context({ args: ['category', 'DOWNLOADER', String(page)] });
    await menu.run(ctx);
    const commandPicker = picker(ctx);
    assert.ok(commandPicker);
    const rows = commandPicker.sections[0].rows;
    assert.ok(rows.length <= 10);
    selected.push(...rows.filter(row => row.description === 'Run command').map(row => row.rowId.slice(1)));
    if (page < Math.ceil(downloader.commands.length / 7)) {
      assert.ok(rows.some(row => row.title === 'NEXT COMMANDS →'));
    }
  }

  assert.deepEqual(selected, downloader.commands);
});

test('category pagination uses the configured command prefix and stays within the row limit', async () => {
  const ctx = context({ args: ['page', '2'], prefix: '!' });
  await menu.run(ctx);
  const categoryPicker = picker(ctx);
  assert.ok(categoryPicker);
  assert.ok(categoryPicker.sections[0].rows.length <= 10);
  assert.ok(categoryPicker.sections[0].rows.every(row => row.rowId.startsWith('!menu ')));
});
