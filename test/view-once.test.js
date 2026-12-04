'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { unwrap, quotedMessage } = require('../plugins/view-once');

test('view-once helper unwraps nested WhatsApp wrappers', () => {
  const image = { imageMessage: { mimetype: 'image/jpeg' } };
  assert.deepEqual(unwrap({ viewOnceMessageV2: { message: { ephemeralMessage: { message: image } } } }), image);
});

test('view-once helper finds media quoted by a command message', () => {
  const quoted = { viewOnceMessage: { message: { videoMessage: { mimetype: 'video/mp4' } } } };
  const message = { extendedTextMessage: { text: '.vv', contextInfo: { quotedMessage: quoted } } };
  assert.deepEqual(quotedMessage(message), quoted);
});
