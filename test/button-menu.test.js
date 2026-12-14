'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const button = require('../plugins/button');
const menu = require('../plugins/menu');
const { loadPlugins } = require('../plugin-loader');

function context({ args = [], isOwner = true, initial = {} } = {}) {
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
    prefix: '.',
    footer: '© Red Dragon DFS',
    isOwner,
    async getUserConfig() { return config; },
    async setUserConfig(next) { config = next; }
  };
}

function buttonIds(context) {
  const message = context.socket.sent.find(item => item.interactiveButtons);
  return message?.interactiveButtons.map(button => JSON.parse(button.buttonParamsJson).id) || [];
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

test('menu includes a three-command page plus Next by default and omits buttons when disabled', async () => {
  const enabled = context();
  await menu.run(enabled);
  const enabledChoices = enabled.socket.sent.find(message => message.interactiveButtons);
  assert.ok(enabledChoices);
  assert.ok(enabledChoices.image, 'the selected theme artwork is attached to the button message');
  assert.match(enabledChoices.caption, /ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs[\s\S]*ᴍᴀᴋᴇ ᴛʜɪɴɢs ᴄᴏᴏʟ/);
  assert.match(enabledChoices.caption, /Downloaders[\s\S]*Music & Audio[\s\S]*Other Tools/);
  assert.match(enabledChoices.caption, /BUTTON PAGE 1\/\d+ · COMMANDS 1-3 OF/);
  assert.match(enabledChoices.caption, /• \.download[\s\S]*• \.movie[\s\S]*• \.movies/);
  assert.deepEqual(buttonIds(enabled), ['.download', '.movie', '.movies', '.menu page 2']);

  const disabled = context({ initial: { INTERACTIVE_BUTTONS_ENABLED: false } });
  await menu.run(disabled);
  const disabledMenu = disabled.socket.sent.find(message => message.image);
  assert.ok(disabledMenu);
  assert.match(disabledMenu.caption, /ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs[\s\S]*ᴍᴀᴋᴇ ᴛʜɪɴɢs ᴄᴏᴏʟ/);
  assert.match(disabledMenu.caption, /Downloaders[\s\S]*Music & Audio[\s\S]*Other Tools/);
  assert.deepEqual(buttonIds(disabled), []);
});

test('Next advances the attached command choices while preserving the menu image and categories', async () => {
  const next = context({ args: ['page', '2'] });
  await menu.run(next);
  const nextChoices = next.socket.sent.find(message => message.interactiveButtons);
  assert.ok(nextChoices.image);
  assert.match(nextChoices.caption, /BUTTON PAGE 2\/\d+ · COMMANDS 4-6 OF/);
  assert.match(nextChoices.caption, /• \.clip[\s\S]*• \.vlipsy[\s\S]*• \.ytsearch/);
  assert.match(nextChoices.caption, /Downloaders[\s\S]*Music & Audio[\s\S]*Other Tools/);
  assert.deepEqual(buttonIds(next), ['.clip', '.vlipsy', '.ytsearch', '.menu page 3']);
});

test('a legacy menu-only false setting still suppresses buttons until changed', async () => {
  const legacy = context({ initial: { MENU_BUTTONS_ENABLED: false } });
  await menu.run(legacy);
  assert.deepEqual(buttonIds(legacy), []);
});
