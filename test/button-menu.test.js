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

function menuButtons(ctx) {
  return ctx.socket.sent.find(message => Array.isArray(message.interactiveButtons));
}

function choices(message) {
  return message.interactiveButtons.map(button => JSON.parse(button.buttonParamsJson));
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

test('menu opens visible category reply buttons instead of a list picker or extra status card', async () => {
  const ctx = context();
  await menu.run(ctx);
  const categoryMenu = menuButtons(ctx);
  assert.ok(categoryMenu, 'menu must send actual tap-to-select buttons');
  assert.equal(categoryMenu.title, 'RED XMD MENU');
  assert.match(categoryMenu.text, /Choose a command category/);
  assert.equal(categoryMenu.sections, undefined, 'do not send the unsupported list-picker format');
  assert.equal(ctx.socket.sent.length, 1, 'menu should not add a separate status/quick-actions card');
  const items = choices(categoryMenu);
  assert.ok(items.length > 1 && items.length <= 10);
  assert.ok(items.some(item => item.display_text === 'DOWNLOADER'));
  assert.ok(items.every(item => item.id.startsWith('.menu ')));
});

test('selecting a category sends real command buttons plus pagination and a menu button', async () => {
  const ctx = context({ args: ['category', 'DOWNLOADER'] });
  await menu.run(ctx);
  const commandMenu = menuButtons(ctx);
  assert.ok(commandMenu);
  assert.equal(commandMenu.title, 'DOWNLOADER');
  assert.match(commandMenu.text, /Tap a command to run it/);
  const items = choices(commandMenu);
  assert.ok(items.length <= 10);
  assert.ok(items.some(item => item.id === '.download'));
  assert.ok(items.some(item => item.id === '.movie'));
  assert.equal(items.at(-1).id, '.menu');
  assert.ok(items.some(item => item.display_text === 'NEXT COMMANDS →'));
});

test('every category command is reachable over button pages without exceeding the limit', async () => {
  const downloader = menu.getCategories().find(category => category.name === 'DOWNLOADER');
  assert.ok(downloader);
  const selected = [];

  for (let page = 1; page <= Math.ceil(downloader.commands.length / 7); page += 1) {
    const ctx = context({ args: ['category', 'DOWNLOADER', String(page)] });
    await menu.run(ctx);
    const commandMenu = menuButtons(ctx);
    assert.ok(commandMenu);
    const items = choices(commandMenu);
    assert.ok(items.length <= 10);
    selected.push(...items.filter(item => /^\.[a-z]/.test(item.id) && item.id !== '.menu' && !item.id.startsWith('.menu ')).map(item => item.id.slice(1)));
    if (page < Math.ceil(downloader.commands.length / 7)) {
      assert.ok(items.some(item => item.display_text === 'NEXT COMMANDS →'));
    }
  }

  assert.deepEqual(selected, downloader.commands);
});

test('category pagination uses the configured command prefix', async () => {
  const ctx = context({ args: ['page', '2'], prefix: '!' });
  await menu.run(ctx);
  const categoryMenu = menuButtons(ctx);
  assert.ok(categoryMenu);
  assert.ok(choices(categoryMenu).every(item => item.id.startsWith('!menu ')));
});
