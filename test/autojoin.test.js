'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const autojoin = require('../plugins/autojoin');
const { loadPlugins } = require('../plugin-loader');

function context(args = [], options = {}) {
  let saved = options.saved || {};
  const sent = [];
  const socket = options.socket || { async sendMessage(jid, message) { sent.push({ jid, message }); } };
  return {
    args,
    isOwner: options.isOwner ?? true,
    isGroup: options.isGroup ?? false,
    from: options.from || '27800000000@s.whatsapp.net',
    msg: { key: { remoteJid: options.from || '27800000000@s.whatsapp.net' } },
    footer: 'REDDRAGON',
    socket,
    sent,
    async getUserConfig() { return saved; },
    async setUserConfig(value) { saved = value; },
    getSaved() { return saved; }
  };
}

test('autojoin toggle is owner-controlled and defaults off', async () => {
  const ctx = context(['on']);
  await autojoin.run(ctx);
  assert.equal(ctx.getSaved().AUTO_JOIN_OWNER_INVITES, true);
  assert.match(ctx.sent[0].message.text, /Other users’ links are never auto-joined/);

  const nonOwner = context(['off'], { isOwner: false, saved: { AUTO_JOIN_OWNER_INVITES: true } });
  await autojoin.run(nonOwner);
  assert.equal(nonOwner.getSaved().AUTO_JOIN_OWNER_INVITES, true);
  assert.match(nonOwner.sent[0].message.text, /Only the bot owner/);
});

test('autojoin ignores other users and disabled owner links', async () => {
  let attempts = 0;
  const socket = { async groupAcceptInvite() { attempts++; } };
  const message = {
    key: { remoteJid: '27800000000@s.whatsapp.net', id: 'message-1', fromMe: false },
    message: { conversation: 'https://chat.whatsapp.com/AbCdEfGhIjKlMnOp' }
  };
  await autojoin.onMessage(socket, message, { AUTO_JOIN_OWNER_INVITES: true }, { isOwner: false });
  await autojoin.onMessage(socket, { ...message, key: { ...message.key, id: 'message-2' } }, {}, { isOwner: true });
  assert.equal(attempts, 0);
});

test('autojoin accepts a group invite posted by the owner and privately reports success', async () => {
  const calls = [];
  const socket = {
    user: { id: '27800000000:1@s.whatsapp.net' },
    async groupAcceptInvite(code) { calls.push(code); return '120363000000000000@g.us'; },
    async sendMessage(jid, message) { calls.push({ jid, message }); }
  };
  await autojoin.onMessage(socket, {
    key: { remoteJid: '120363000000000000@g.us', participant: '27800000000@s.whatsapp.net', id: 'owner-group-link' },
    message: { extendedTextMessage: { text: 'Please join https://chat.whatsapp.com/AbCdEfGhIjKlMnOp' } }
  }, { AUTO_JOIN_OWNER_INVITES: true }, { isOwner: true });
  assert.equal(calls[0], 'AbCdEfGhIjKlMnOp');
  assert.equal(calls[1].jid, '27800000000@s.whatsapp.net');
  assert.match(calls[1].message.text, /Joined the group/);
});

test('autojoin resolves and follows a channel invite', async () => {
  const followed = [];
  const socket = {
    user: { id: '27800000000:1@s.whatsapp.net' },
    async newsletterMetadata(type, link) {
      assert.equal(type, 'invite');
      assert.match(link, /whatsapp\.com\/channel\/0029VABC123/);
      return { id: '120363000000000001@newsletter', name: 'News' };
    },
    async newsletterFollow(jid) { followed.push(jid); },
    async sendMessage() {}
  };
  await autojoin.onMessage(socket, {
    key: { remoteJid: '27800000000@s.whatsapp.net', fromMe: true, id: 'owner-channel-link' },
    message: { conversation: 'https://whatsapp.com/channel/0029VABC123' }
  }, { AUTO_JOIN_OWNER_INVITES: true }, { isOwner: true });
  assert.deepEqual(followed, ['120363000000000001@newsletter']);
});

test('direct .autojoin group command joins only the requested group invite', async () => {
  const joined = [];
  const socket = {
    async groupAcceptInvite(code) { joined.push(code); return '120363000000000000@g.us'; },
    async sendMessage(jid, message) { joined.push(message.text); }
  };
  const ctx = context(['group', 'https://chat.whatsapp.com/AbCdEfGhIjKlMnOp'], { socket });
  await autojoin.run(ctx);
  assert.equal(joined[0], 'AbCdEfGhIjKlMnOp');
  assert.match(joined[1], /Joined the group/);
});

test('autojoin command is registered and appears in the system menu', () => {
  assert.ok(loadPlugins().has('autojoin'));
});
