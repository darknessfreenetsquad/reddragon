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
  assert.equal(enabled.socket.sent.some(message => message.image), false);
  assert.match(enabledChoices.text, /Choose a command from this page:[\s\S]*• \.download[\s\S]*• \.movie[\s\S]*• \.movies/);
  assert.deepEqual(buttonIds(enabled), ['.download', '.movie', '.movies', '.menu page 2']);

  const disabled = context({ initial: { INTERACTIVE_BUTTONS_ENABLED: false } });
  await menu.run(disabled);
  assert.ok(disabled.socket.sent.some(message => message.image));
  assert.deepEqual(buttonIds(disabled), []);
});

test('Next advances to the next command page without repeating the menu image', async () => {
  const next = context({ args: ['page', '2'] });
  await menu.run(next);
  assert.equal(next.socket.sent.some(message => message.image), false);
  const nextChoices = next.socket.sent.find(message => message.interactiveButtons);
  assert.match(nextChoices.text, /Choose a command from this page:[\s\S]*• \.clip[\s\S]*• \.vlipsy[\s\S]*• \.ytsearch/);
  assert.deepEqual(buttonIds(next), ['.clip', '.vlipsy', '.ytsearch', '.menu page 3']);
});

test('a legacy menu-only false setting still suppresses buttons until changed', async () => {
  const legacy = context({ initial: { MENU_BUTTONS_ENABLED: false } });
  await menu.run(legacy);
  assert.deepEqual(buttonIds(legacy), []);
});
