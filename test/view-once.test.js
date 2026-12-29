'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { unwrap, contextFromCommand, getQuotedSource, captureViewOnce, getCapturedMedia } = require('../plugins/view-once');

test('view-once helper unwraps nested WhatsApp wrappers', () => {
  const image = { imageMessage: { mimetype: 'image/jpeg' } };
  const result = unwrap({ viewOnceMessageV2: { message: { ephemeralMessage: { message: image } } } });
  assert.deepEqual(result.content, image);
  assert.equal(result.isViewOnce, true);
});

test('view-once helper reads quoted context from an ephemeral command message', () => {
  const quoted = { viewOnceMessage: { message: { videoMessage: { mimetype: 'video/mp4' } } } };
  const message = { ephemeralMessage: { message: { extendedTextMessage: {
    text: '.vv',
    contextInfo: { stanzaId: 'quoted-1', participant: '111@s.whatsapp.net', quotedMessage: quoted }
  } } } };
  assert.equal(contextFromCommand(message).stanzaId, 'quoted-1');
  const sources = getQuotedSource({ key: { remoteJid: '123@g.us' }, message }, {});
  assert.deepEqual(sources[0].message, quoted);
  assert.equal(sources[0].key.id, 'quoted-1');
});

test('view-once helper uses the original cached message when WhatsApp omits quotedMessage', () => {
  const original = { viewOnceMessageV2: { message: { imageMessage: { mediaKey: Buffer.from('key') } } } };
  const cache = new Map([['quoted-2', { key: { remoteJid: '123@g.us', id: 'quoted-2', participant: '111@s.whatsapp.net' }, message: original }]]);
  const socket = { __redDragonRecentMessages: new Map([['123@g.us', cache]]) };
  const command = { key: { remoteJid: '123@g.us' }, message: { extendedTextMessage: {
    text: '.vv',
    contextInfo: { stanzaId: 'quoted-2', participant: '111@s.whatsapp.net' }
  } } };
  const sources = getQuotedSource(command, socket);
  assert.equal(sources.length, 1);
  assert.equal(sources[0].cached, true);
  assert.deepEqual(sources[0].message, original);
});

function makeViewOnceContext(command = 'vv') {
  const from = '123@g.us';
  const msg = {
    key: { remoteJid: from, id: 'command-1' },
    message: { extendedTextMessage: {
      text: `.${command}`,
      contextInfo: {
        stanzaId: 'quoted-1',
        participant: '111@s.whatsapp.net',
        quotedMessage: { viewOnceMessageV2: { message: {
          imageMessage: { mimetype: 'image/jpeg', caption: 'sample photo', mediaKey: Buffer.from('key') }
        } } }
      }
    } }
  };
  const sent = [];
  return {
    command,
    from,
    msg,
    isOwner: true,
    footer: '> RED DRAGON DFS',
    socket: {
      sent,
      sendMessage: async (jid, content, options) => { sent.push({ jid, content, options }); }
    }
  };
}

test('.vv falls back to the vv2 direct-stream downloader when its primary method errors', async () => {
  const { processViewOnce } = require('../plugins/view-once');
  const ctx = makeViewOnceContext('vv');
  let fallbackCalls = 0;
  await processViewOnce(ctx, {
    primary: async () => { throw new Error('primary download failed'); },
    fallback: async (_socket, source) => {
      fallbackCalls += 1;
      assert.ok(source.message.viewOnceMessageV2);
      return {
        kind: 'imageMessage',
        payload: { mimetype: 'image/jpeg', caption: 'sample photo' },
        buffer: Buffer.from('image bytes')
      };
    }
  });

  assert.equal(fallbackCalls, 1);
  const mediaMessage = ctx.socket.sent.at(-1);
  assert.equal(mediaMessage.content.caption, 'sample photo');
  assert.deepEqual(mediaMessage.content.image, Buffer.from('image bytes'));
  assert.equal(mediaMessage.options.quoted, ctx.msg);
});

test('.vv2 invokes the fallback downloader directly and is registered as a command', async () => {
  const viewOnce = require('../plugins/view-once');
  const ctx = makeViewOnceContext('vv2');
  let fallbackCalls = 0;
  await viewOnce.processViewOnce(ctx, {
    primary: async () => { throw new Error('primary should not run for vv2'); },
    fallback: async () => {
      fallbackCalls += 1;
      return {
        kind: 'imageMessage',
        payload: { mimetype: 'image/jpeg' },
        buffer: Buffer.from('vv2 bytes')
      };
    }
  });
  assert.ok(viewOnce.commands.includes('vv2'));
  assert.equal(fallbackCalls, 1);
  assert.deepEqual(ctx.socket.sent.at(-1).content.image, Buffer.from('vv2 bytes'));
});

test('.vv denies users not authorized as the owner or paired WhatsApp account', async () => {
  const { processViewOnce } = require('../plugins/view-once');
  const ctx = makeViewOnceContext('vv');
  ctx.isOwner = false;
  let downloadCalls = 0;
  await processViewOnce(ctx, {
    primary: async () => { downloadCalls += 1; },
    fallback: async () => { downloadCalls += 1; }
  });
  assert.equal(downloadCalls, 0);
  assert.match(ctx.socket.sent.at(-1).content.text, /owner or the paired WhatsApp account/i);
});

test('.vv accepts dispatcher-authorized owner or paired-account context', async () => {
  const { processViewOnce } = require('../plugins/view-once');
  const ctx = makeViewOnceContext('vv');
  assert.equal(ctx.isOwner, true);
  await processViewOnce(ctx, {
    primary: async () => ({ kind: 'imageMessage', payload: {}, buffer: Buffer.from('authorized') })
  });
  assert.deepEqual(ctx.socket.sent.at(-1).content.image, Buffer.from('authorized'));
});

function viewOnceMessage(chatId, messageId) {
  return {
    key: { remoteJid: chatId, id: messageId },
    message: { viewOnceMessageV2: { message: {
      imageMessage: { mimetype: 'image/jpeg', mediaKey: Buffer.from('media-key') }
    } } }
  };
}

test('auto-capture stores supported view-once media for later owner retrieval', async () => {
  const chatId = 'vv-capture-chat@g.us';
  const msg = viewOnceMessage(chatId, 'vv-capture-basic');
  const captured = Buffer.from('captured bytes');
  const ok = await captureViewOnce({}, msg, {
    primary: async () => ({ kind: 'imageMessage', payload: { mimetype: 'image/jpeg' }, buffer: captured })
  });
  assert.equal(ok, true);
  assert.deepEqual(getCapturedMedia(chatId, msg.key.id).buffer, captured);
});

test('auto-capture cache remains bounded by item count', async () => {
  const chatId = 'vv-capture-limit@g.us';
  for (let index = 0; index < 51; index += 1) {
    const msg = viewOnceMessage(chatId, `vv-item-${index}`);
    await captureViewOnce({}, msg, {
      primary: async () => ({ kind: 'imageMessage', payload: {}, buffer: Buffer.from([index]) })
    });
  }
  assert.equal(getCapturedMedia(chatId, 'vv-item-0'), null);
  assert.deepEqual(getCapturedMedia(chatId, 'vv-item-50').buffer, Buffer.from([50]));
});

test('auto-capture cache evicts oldest entries to stay under the total byte limit', async () => {
  const chatId = 'vv-capture-bytes@g.us';
  const payload = Buffer.alloc(18 * 1024 * 1024, 1);
  for (let index = 0; index < 4; index += 1) {
    const msg = viewOnceMessage(chatId, `vv-bytes-${index}`);
    await captureViewOnce({}, msg, {
      primary: async () => ({ kind: 'imageMessage', payload: {}, buffer: Buffer.from(payload) })
    });
  }
  assert.equal(getCapturedMedia(chatId, 'vv-bytes-0'), null);
  assert.ok(getCapturedMedia(chatId, 'vv-bytes-3'));
});
