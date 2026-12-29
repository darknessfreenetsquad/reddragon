'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const ai = require('../plugins/ai');
const { loadPlugins } = require('../plugin-loader');
const originalPakidevKey = process.env.PAKIDEV_API_KEY;

process.env.PAKIDEV_API_KEY = 'test-pakidev-key';
test.after(() => {
  if (originalPakidevKey === undefined) delete process.env.PAKIDEV_API_KEY;
  else process.env.PAKIDEV_API_KEY = originalPakidevKey;
});

function makeContext({ question = 'Explain quantum computing', isOwner = false, isGroup = true } = {}) {
  const sent = [];
  const from = isGroup ? '12345-678@g.us' : '27800000000@s.whatsapp.net';
  const msg = {
    key: { remoteJid: from, id: 'msg-1' },
    pushName: 'Test User',
    message: {
      extendedTextMessage: {
        text: `.ai ${question}`,
        contextInfo: {
          mentionedJid: ['257700000000@s.whatsapp.net'],
          participant: '233500000000@s.whatsapp.net',
          quotedMessage: { conversation: 'Quoted message for context' }
        }
      }
    }
  };
  return {
    args: question.split(/\s+/),
    footer: '> RED DRAGON DFS',
    from,
    groupMetadata: {
      subject: 'Test group',
      owner: '233500000000@s.whatsapp.net',
      participants: [
        { id: '257700000000@s.whatsapp.net' },
        { id: '233500000000@s.whatsapp.net' }
      ]
    },
    isBotAdmin: true,
    isGroup,
    isGroupAdmin: false,
    isOwner,
    msg,
    sender: '257700000000@s.whatsapp.net',
    senderNumber: '257700000000',
    socket: {
      sent,
      groupMetadata: async () => ({ participants: [] }),
      sendMessage: async (jid, content, options) => {
        sent.push({ jid, content, options });
        return {};
      }
    }
  };
}

test('AI plugin registers .ai and .ask command aliases', () => {
  const registry = loadPlugins();
  assert.equal(registry.get('ai'), ai);
  assert.equal(registry.get('ask'), ai);
});

test('AI sends group, quoted-message, mention, and role context to the configured service', async () => {
  const ctx = makeContext();
  const originalGet = axios.get;
  let request;
  axios.get = async (url, options) => {
    request = { url, options };
    return { data: { response: 'Quantum computers use quantum states.' } };
  };
  try {
    await ai.run(ctx);
  } finally {
    axios.get = originalGet;
  }

  assert.equal(request.url, 'https://api.pakidev.com/v1/ai');
  assert.equal(request.options.timeout, 30000);
  assert.equal(request.options.headers['x-api-key'], 'test-pakidev-key');
  const prompt = request.options.params.prompt;
  assert.match(prompt, /Group Name: "Test group"/);
  assert.match(prompt, /Sender Number: 257700000000/);
  assert.match(prompt, /Quoted Text: Quoted message for context/);
  assert.match(prompt, /257700000000@s\.whatsapp\.net/);
  assert.match(prompt, /Is Bot Admin: true/);
  assert.equal(ctx.socket.sent[0].content.react.text, '🤖');
  assert.match(ctx.socket.sent.at(-1).content.text, /Quantum computers use quantum states/);
  assert.equal(ctx.socket.sent.at(-1).options.quoted, ctx.msg);
});

test('only the owner can trigger tag-all through an explicit AI request', async () => {
  const originalGet = axios.get;
  axios.get = async () => ({ data: { response: 'Done.' } });
  try {
    const owner = makeContext({ question: 'tag everyone about the meeting', isOwner: true });
    await ai.run(owner);
    const announcement = owner.socket.sent.find(item => Array.isArray(item.content.mentions));
    assert.ok(announcement);
    assert.equal(announcement.content.mentions.length, 2);

    const regularUser = makeContext({ question: 'tag everyone about the meeting', isOwner: false });
    await ai.run(regularUser);
    assert.equal(regularUser.socket.sent.some(item => Array.isArray(item.content.mentions)), false);
  } finally {
    axios.get = originalGet;
  }
});

test('AI handles missing questions and service errors without throwing', async () => {
  const empty = makeContext({ question: '', isGroup: false });
  empty.args = [];
  empty.msg.message.extendedTextMessage.contextInfo.quotedMessage = undefined;
  await ai.run(empty);
  assert.match(empty.socket.sent.at(-1).content.text, /Usage: \.ai/);

  const ctx = makeContext({ isGroup: false });
  const originalGet = axios.get;
  axios.get = async () => { throw new Error('offline'); };
  try {
    await ai.run(ctx);
  } finally {
    axios.get = originalGet;
  }
  assert.match(ctx.socket.sent.at(-1).content.text, /offline/);
});

test('AI reports when the Pakidev key is missing', async () => {
  delete process.env.PAKIDEV_API_KEY;
  const ctx = makeContext({ isGroup: false });
  await ai.run(ctx);
  assert.match(ctx.socket.sent.at(-1).content.text, /Set PAKIDEV_API_KEY/);
  process.env.PAKIDEV_API_KEY = 'test-pakidev-key';
});
