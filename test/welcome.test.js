'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const welcome = require('../plugins/welcome');
const { loadPlugins } = require('../plugin-loader');
const {
  buildWelcomeCaption,
  isGroupWelcomeEnabled,
  setGroupWelcomeEnabled
} = require('../lib/welcome');

function context({ args = [], isGroup = true, isGroupAdmin = true, isOwner = false, from = '12345-678@g.us', initial = {} } = {}) {
  let config = { ...initial };
  return {
    args,
    isGroup,
    isGroupAdmin,
    isOwner,
    from,
    footer: '© Red Dragon DFS',
    msg: { key: { remoteJid: from } },
    socket: {
      sent: [],
      async sendMessage(to, message, options) { this.sent.push({ to, message, options }); }
    },
    async getUserConfig() { return config; },
    async setUserConfig(next) { config = next; },
    currentConfig() { return config; }
  };
}

test('welcome command loads and remains discoverable', () => {
  assert.ok(loadPlugins().has('welcome'));
});

test('welcome is enabled by default and can be switched off/on per group', async () => {
  const groupA = '12345-678@g.us';
  const groupB = '98765-432@g.us';
  assert.equal(isGroupWelcomeEnabled({}, groupA), true);

  const off = context({ args: ['off'], from: groupA });
  await welcome.run(off);
  assert.equal(isGroupWelcomeEnabled(off.currentConfig(), groupA), false);
  assert.equal(isGroupWelcomeEnabled(off.currentConfig(), groupB), true);
  assert.match(off.socket.sent.at(-1).message.text, /now OFF/);

  const on = context({ args: ['on'], from: groupA, initial: off.currentConfig() });
  await welcome.run(on);
  assert.equal(isGroupWelcomeEnabled(on.currentConfig(), groupA), true);
  assert.equal(isGroupWelcomeEnabled(on.currentConfig(), groupB), true);
  assert.match(on.socket.sent.at(-1).message.text, /now ON/);
});

test('welcome toggle requires a group admin or bot owner', async () => {
  const denied = context({ args: ['off'], isGroupAdmin: false, isOwner: false });
  await welcome.run(denied);
  assert.match(denied.socket.sent.at(-1).message.text, /Only group admins or the bot owner/);
  assert.equal(denied.currentConfig().GROUP_WELCOME_SETTINGS, undefined);
});

test('welcome toggle only works in groups', async () => {
  const privateChat = context({ args: ['on'], isGroup: false, from: '12345@s.whatsapp.net' });
  await welcome.run(privateChat);
  assert.match(privateChat.socket.sent.at(-1).message.text, /only works inside a group/i);
});

test('group welcome caption is polished, includes the group name and pings each new member', () => {
  const { text, mentions } = buildWelcomeCaption({
    participants: ['27812345678:12@s.whatsapp.net', '27887654321@s.whatsapp.net'],
    groupName: 'RED DRAGON COMMUNITY',
    message: 'Welcome aboard!',
    footer: '© Red Dragon DFS'
  });
  assert.match(text, /REDDRAGON/);
  assert.match(text, /WELCOME/);
  assert.match(text, /RED DRAGON COMMUNITY/);
  assert.match(text, /Welcome aboard!/);
  assert.match(text, /@27812345678/);
  assert.match(text, /@27887654321/);
  assert.deepEqual(mentions, ['27812345678:12@s.whatsapp.net', '27887654321@s.whatsapp.net']);
  assert.match(text, /© Red Dragon DFS/);
});

test('group welcome settings preserve unrelated config values', () => {
  const next = setGroupWelcomeEnabled({ FEATURE: true }, 'group@g.us', false);
  assert.equal(next.FEATURE, true);
  assert.equal(next.GROUP_WELCOME_SETTINGS['group@g.us'], false);
});
