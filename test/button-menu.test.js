'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const button = require('../plugins/button');
const menu = require('../plugins/menu');
const { loadPlugins } = require('../plugin-loader');

function context({ args = [], command = 'menu', isOwner = true, initial = {} } = {}) {
  let config = { ...initial };
  const socket = {
    sent: [],
    relayed: [],
    async sendMessage(to, message) { this.sent.push(message); },
    async relayMessage(to, message) { this.relayed.push({ to, message }); }
  };
  return {
    socket,
    from: '27634988678@s.whatsapp.net',
    msg: { key: { remoteJid: '27634988678@s.whatsapp.net' } },
    args,
    command,
    prefix: '.',
    footer: '© Red Dragon DFS',
    isOwner,
    async getUserConfig() { return config; },
    async setUserConfig(next) { config = next; }
  };
}

function listPayload(context) {
  const message = context.socket.relayed[0]?.message?.viewOnceMessage?.message?.interactiveMessage;
  const button = message?.nativeFlowMessage?.buttons?.find(item => item.name === 'single_select');
  return button ? JSON.parse(button.buttonParamsJson) : null;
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

test('menu opens a Duke-style category picker and retains the themed intro', async () => {
  const enabled = context();
  await menu.run(enabled);
  const payload = listPayload(enabled);
  assert.ok(payload, 'menu sends a native single-select category list');
  assert.ok(enabled.socket.sent.some(message => message.image || message.text));
  assert.match(enabled.socket.sent[0].caption || enabled.socket.sent[0].text, /ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs[\s\S]*ᴛᴏᴛᴀʟ ᴄᴏᴍᴍᴀɴᴅs/i);
  const rows = payload.sections.flatMap(section => section.rows);
  assert.ok(rows.some(row => row.id === '.menu category downloaders page 1'));
  assert.ok(rows.some(row => row.title.includes('Music')));
});

test('selecting a category opens its commands with pagination and a back row', async () => {
  const selected = context({ args: ['category', 'downloaders', 'page', '1'] });
  await menu.run(selected);
  const payload = listPayload(selected);
  assert.ok(payload);
  const rows = payload.sections.flatMap(section => section.rows);
  assert.ok(rows.some(row => row.id === '.download'));
  assert.ok(rows.some(row => row.id === '.movie'));
  assert.ok(rows.some(row => row.id === '.menu'));
});

test('menu2 remains a full text-list fallback and menu3 opens the interactive picker', async () => {
  const textMenu = context({ command: 'menu2' });
  await menu.run(textMenu);
  assert.match(textMenu.socket.sent[0].text, /Downloaders/);
  assert.equal(textMenu.socket.relayed.length, 0);

  const interactiveMenu = context({ command: 'menu3' });
  await menu.run(interactiveMenu);
  assert.ok(listPayload(interactiveMenu));
});

test('button-off mode sends the full text menu without interactive selection', async () => {
  const disabled = context({ initial: { INTERACTIVE_BUTTONS_ENABLED: false } });
  await menu.run(disabled);
  assert.match(disabled.socket.sent[0].text, /Downloaders/);
  assert.equal(disabled.socket.relayed.length, 0);
});
