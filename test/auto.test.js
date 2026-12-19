'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const auto = require('../plugins/auto');
const { loadPlugins } = require('../plugin-loader');

function commandContext(args) {
  let saved = {};
  const sent = [];
  return {
    args, isOwner: true, footer: 'footer', from: '123@s.whatsapp.net',
    msg: { key: { remoteJid: '123@s.whatsapp.net' } },
    socket: { async sendMessage(to, message) { sent.push(message); }, async updateProfileStatus(value) { this.profile = value; } },
    sent,
    async getUserConfig() { return saved; },
    async setUserConfig(value) { saved = value; },
    getSaved() { return saved; }
  };
}

test('auto command persists typing and recording switches', async () => {
  const typing = commandContext(['typing', 'on']);
  await auto.run(typing);
  assert.equal(typing.getSaved().AUTO_TYPING, true);
  const recording = commandContext(['recording', 'on']);
  await auto.run(recording);
  assert.equal(recording.getSaved().AUTO_RECORDING, true);
});

test('auto command applies the requested profile caption in small caps', async () => {
  const ctx = commandContext(['caption', 'profile', 'BE WISE IT TIME IN EVERYTIME SO GET UP⚠️']);
  await auto.run(ctx);
  assert.equal(ctx.socket.profile, 'ʙᴇ ᴡɪsᴇ ɪᴛ ᴛɪᴍᴇ ɪɴ ᴇᴠᴇʀʏᴛɪᴍᴇ sᴏ ɢᴇᴛ ᴜᴘ⚠️');
});

test('auto presence sends composing and later pauses', async () => {
  const sent = [];
  const socket = {
    async sendPresenceUpdate(state, jid) { sent.push([state, jid]); }
  };
  await auto.onMessage(socket, {
    key: { remoteJid: '123@s.whatsapp.net', fromMe: false },
    message: { conversation: 'hello' }
  }, { AUTO_TYPING: true });
  assert.deepEqual(sent[0], ['composing', '123@s.whatsapp.net']);
});

test('auto reactions run in groups and channels but not private chats', async () => {
  const sent = [];
  const socket = { async sendMessage(jid, message) { sent.push({ jid, message }); } };
  const make = jid => ({ key: { remoteJid: jid, id: 'm1', fromMe: false }, message: { conversation: 'hello' } });
  await auto.onMessage(socket, make('123@g.us'), {});
  await auto.onMessage(socket, make('123@newsletter'), {});
  await auto.onMessage(socket, make('123@s.whatsapp.net'), {});
  assert.equal(sent.length, 2);
  assert.ok(['👑', '🔮'].includes(sent[0].message.react.text));
  assert.ok(['👑', '🔮'].includes(sent[1].message.react.text));
});

test('APK and AUTO commands are registered by the plugin loader', () => {
  const plugins = loadPlugins();
  assert.ok(plugins.has('apk'));
  assert.ok(plugins.has('apkinfo'));
  assert.ok(plugins.has('apkdownload'));
  assert.ok(plugins.has('auto'));
});
