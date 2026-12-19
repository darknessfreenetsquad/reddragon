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

function picker(ctx) {
  return ctx.socket.sent.find(message => Array.isArray(message.interactiveButtons) &&
    message.interactiveButtons.some(button => button.name === 'single_select'));
}

function menuList(message) {
  const button = message.interactiveButtons.find(item => item.name === 'single_select');
  assert.ok(button, 'message must contain a native single-select menu button');
  return JSON.parse(button.buttonParamsJson);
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

test('menu opens the native Open menu sheet on the active themed image with normal RED XMD header', async () => {
  const ctx = context();
  await menu.run(ctx);
  const categoryMenu = picker(ctx);
  assert.ok(categoryMenu, 'menu must send a native single-select picker');
  assert.equal(categoryMenu.title, 'RED XMD MENU');
  assert.equal(categoryMenu.image.url, getActiveImageTheme().menu);
  assert.match(categoryMenu.caption, /RED XMD MENU/);
  assert.match(categoryMenu.caption, /RED DRAGON DFS/);
  assert.match(categoryMenu.caption, /MAKE THINGS COOL/);
  assert.match(categoryMenu.caption, new RegExp('IMAGE THEME: ' + getActiveImageTheme().name));
  assert.match(categoryMenu.caption, /plugins loaded/);
  assert.match(categoryMenu.caption, /Prefix:/);

  const pickerData = menuList(categoryMenu);
  assert.equal(pickerData.title, 'Open menu');
  const section = pickerData.sections[0];
  assert.equal(section.title, '❌ CATEGORIES');
  assert.ok(section.rows.length > 1 && section.rows.length <= 10);
  assert.ok(section.rows.some(row => /^DOWNLOADER \(\d+\)$/.test(row.title)));
  assert.ok(section.rows.every(row => row.rowId.startsWith('.menu ')));
  assert.ok(section.rows.some(row => row.title === 'NEXT CATEGORIES →'));
  assert.equal(ctx.socket.sent.length, 1, 'menu and native picker should be one themed message');
});

test('selecting a category sends the themed native command list for that category', async () => {
  const ctx = context({ args: ['category', 'DOWNLOADER'] });
  await menu.run(ctx);
  const commandMenu = picker(ctx);
  assert.ok(commandMenu);
  assert.equal(commandMenu.image.url, getActiveImageTheme().menu);
  assert.match(commandMenu.caption, /DOWNLOADER COMMANDS/);
  const pickerData = menuList(commandMenu);
  assert.equal(pickerData.title, 'Open commands');
  const section = pickerData.sections[0];
  assert.equal(section.title, 'DOWNLOADER COMMANDS');
  assert.ok(section.rows.length <= 10);
  assert.ok(section.rows.some(row => row.rowId === '.download'));
  assert.ok(section.rows.some(row => row.rowId === '.movie'));
  assert.equal(section.rows.at(-1).rowId, '.menu');
  assert.ok(section.rows.some(row => row.title === 'NEXT COMMANDS →'));
});

test('every category command is reachable over native list pages without exceeding the row limit', async () => {
  const downloader = menu.getCategories().find(category => category.name === 'DOWNLOADER');
  assert.ok(downloader);
  const selected = [];

  for (let page = 1; page <= Math.ceil(downloader.commands.length / 7); page += 1) {
    const ctx = context({ args: ['category', 'DOWNLOADER', String(page)] });
    await menu.run(ctx);
    const commandMenu = picker(ctx);
    assert.ok(commandMenu);
    const rows = menuList(commandMenu).sections[0].rows;
    assert.ok(rows.length <= 10);
    selected.push(...rows.filter(row => row.description === 'Run command').map(row => row.rowId.slice(1)));
    if (page < Math.ceil(downloader.commands.length / 7)) {
      assert.ok(rows.some(row => row.title === 'NEXT COMMANDS →'));
    }
  }

  assert.deepEqual(selected, downloader.commands);
});

test('category pagination uses the configured command prefix', async () => {
  const ctx = context({ args: ['page', '2'], prefix: '!' });
  await menu.run(ctx);
  const categoryMenu = picker(ctx);
  assert.ok(categoryMenu);
  assert.ok(menuList(categoryMenu).sections[0].rows.every(row => row.rowId.startsWith('!menu ')));
});
