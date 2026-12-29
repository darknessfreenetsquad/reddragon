'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const react = require('../plugins/react');
const menu = require('../plugins/menu');
const { loadPlugins } = require('../plugin-loader');

const originalGet = axios.get;
const originalApiKey = process.env.IZZXD_API_KEY;
after(() => {
  axios.get = originalGet;
  if (originalApiKey === undefined) delete process.env.IZZXD_API_KEY;
  else process.env.IZZXD_API_KEY = originalApiKey;
});

function context({ args = ['https://whatsapp.com/channel/0029VbDyL6d9RZAh3JjEM325/123', '❤️'], isOwner = true } = {}) {
  const sent = [];
  const msg = { key: { remoteJid: '1234567890@s.whatsapp.net', id: 'incoming' } };
  const socket = {
    async sendMessage(to, message, options) {
      sent.push({ to, message, options });
      return { key: { id: `message-${sent.length}` } };
    }
  };
  return { args, isOwner, prefix: '.', footer: 'REDDRAGON', from: msg.key.remoteJid, msg, socket, sent };
}

function setTestKey() { process.env.IZZXD_API_KEY = 'test-only-izzxd-key'; }

test('.react is registered and appears in the CHANNEL menu', () => {
  assert.ok(loadPlugins().has('react'));
  const channel = menu.getCategories().find(category => category.name === 'CHANNEL');
  assert.ok(channel?.commands.includes('react'));
});

test('.react sends the documented URL and emoji parameters with the API key header', async () => {
  setTestKey();
  let request;
  axios.get = async (url, options) => {
    request = { url, options };
    return { data: { success: true, message: 'Reaction added successfully.' } };
  };

  const ctx = context();
  await react.run(ctx);

  assert.equal(request.url, 'https://api.izzxd.my.id/api/whatsapp/reactch');
  assert.deepEqual(request.options.params, {
    url: 'https://whatsapp.com/channel/0029VbDyL6d9RZAh3JjEM325/123',
    reaction: '❤️'
  });
  assert.equal(request.options.headers['X-API-Key'], 'test-only-izzxd-key');
  assert.equal(request.options.timeout, 20_000);
  assert.ok(ctx.sent.some(item => /CHANNEL REACTION SENT/.test(item.message.text || '')));
});

test('.react accepts the emoji before the link and strips a pasted link fragment', () => {
  assert.deepEqual(react.parseReactArgs(['🔥', 'https://www.whatsapp.com/channel/ABC/456#share']), {
    url: 'https://www.whatsapp.com/channel/ABC/456',
    reaction: '🔥'
  });
});

test('.react blocks non-owners before making an API request', async () => {
  setTestKey();
  let called = false;
  axios.get = async () => { called = true; return { data: { success: true } }; };
  const ctx = context({ isOwner: false });
  await react.run(ctx);
  assert.equal(called, false);
  assert.ok(ctx.sent.some(item => /Only the bot owner/.test(item.message.text || '')));
});

test('.react gives a setup message when the API key is missing', async () => {
  delete process.env.IZZXD_API_KEY;
  let called = false;
  axios.get = async () => { called = true; return { data: { success: true } }; };
  const ctx = context();
  await react.run(ctx);
  assert.equal(called, false);
  assert.ok(ctx.sent.some(item => /IZZXD_API_KEY/.test(item.message.text || '')));
});

test('.react rejects non-channel URLs and multi-token reactions before calling IzzXD', async () => {
  setTestKey();
  let called = false;
  axios.get = async () => { called = true; return { data: { success: true } }; };
  const badUrl = context({ args: ['https://example.com/channel/ABC/123', '❤️'] });
  await react.run(badUrl);
  const badReaction = context({ args: ['https://whatsapp.com/channel/ABC/123', 'thumbs', 'up'] });
  await react.run(badReaction);
  assert.equal(called, false);
  assert.ok(badUrl.sent.some(item => /valid WhatsApp channel-post link/.test(item.message.text || '')));
  assert.ok(badReaction.sent.some(item => /single emoji/.test(item.message.text || '')));
});

test('.react reports a provider-side rejection clearly', async () => {
  setTestKey();
  axios.get = async () => ({ data: { success: false, message: 'Post not found.' } });
  const ctx = context();
  await react.run(ctx);
  assert.ok(ctx.sent.some(item => /Post not found/.test(item.message.text || '')));
  assert.equal(ctx.sent.some(item => /CHANNEL REACTION SENT/.test(item.message.text || '')), false);
});
