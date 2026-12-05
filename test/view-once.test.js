'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { unwrap, contextFromCommand, getQuotedSource } = require('../plugins/view-once');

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
