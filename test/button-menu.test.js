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

test('button plugin is loaded and is owner-only', async () => {
  assert.ok(loadPlugins().has('button'));
  const denied = context({ args: ['off'], isOwner: false });
  await button.run(denied);
  assert.match(denied.socket.sent[0].text, /Owner only/);

  const enabled = context({ args: ['on'] });
  await button.run(enabled);
  assert.match(enabled.socket.sent[0].text, /ON/);
});

test('button toggle persists on and off states', async () => {
  const off = context({ args: ['off'] });
  await button.run(off);
  assert.equal((await off.getUserConfig()).MENU_BUTTONS_ENABLED, false);

  const on = context({ args: ['on'], initial: { MENU_BUTTONS_ENABLED: false } });
  await button.run(on);
  assert.equal((await on.getUserConfig()).MENU_BUTTONS_ENABLED, true);
});

test('menu includes buttons by default and omits them when disabled', async () => {
  const enabled = context();
  await menu.run(enabled);
  const enabledImage = enabled.socket.sent.find(message => message.image);
  const enabledButtons = enabled.socket.sent.find(message => message.interactiveButtons);
  assert.ok(enabledImage);
  assert.equal(enabledButtons.interactiveButtons.length, 5);
  assert.deepEqual(enabledButtons.interactiveButtons.map(button => JSON.parse(button.buttonParamsJson).id), [
    '.alive', '.ping', '.play', '.imagetheme', '.rps rock'
  ]);

  const disabled = context({ initial: { MENU_BUTTONS_ENABLED: false } });
  await menu.run(disabled);
  assert.ok(disabled.socket.sent.some(message => message.image));
  assert.equal(disabled.socket.sent.some(message => message.interactiveButtons), false);
});
