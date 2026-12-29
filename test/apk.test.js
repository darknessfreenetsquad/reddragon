'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const apk = require('../plugins/apk');
const { loadPlugins } = require('../plugin-loader');

const originalGet = axios.get;
after(() => { axios.get = originalGet; });

function context(command = 'apk', args = ['Signal']) {
  const sent = [];
  const socket = {
    async sendMessage(to, message, options) {
      sent.push({ to, message, options });
      if (message.react) return { key: { id: 'reaction' } };
      if (!message.edit) return { key: { id: `message-${sent.length}` } };
      return { key: { id: `edit-${sent.length}` } };
    }
  };
  const msg = { key: { remoteJid: '1234567890@s.whatsapp.net', id: 'incoming' } };
  return { command, args, prefix: '.', footer: 'REDDRAGON', from: msg.key.remoteJid, msg, socket, sent };
}

function aptoideApp(overrides = {}) {
  return {
    name: 'Signal Messenger',
    size: 2_097_152,
    package: 'org.thoughtcrime.securesms',
    developer: { name: 'Signal Foundation' },
    stats: { rating: { avg: 4.7 } },
    file: { path_alt: 'http://pool.apk.aptoide.com/signal.apk', path: 'https://aptoide.com/signal.apk' },
    ...overrides
  };
}

test('APK, metadata, and download aliases are registered without collisions', () => {
  const plugins = loadPlugins();
  for (const name of ['apk', 'apkinfo', 'apkdownload', 'apkdl', 'getapk', 'getapp', 'appdl', 'playstore']) {
    assert.ok(plugins.has(name), `missing command ${name}`);
  }
});

test('APK download searches Aptoide over HTTPS and sends a themed APK document', async () => {
  let request;
  axios.get = async (url, options) => {
    request = { url, options };
    return { data: { datalist: { list: [aptoideApp()] } } };
  };

  const ctx = context('apk', ['Signal', 'Messenger']);
  await apk.run(ctx);

  assert.equal(request.url, 'https://ws75.aptoide.com/api/7/apps/search/query=Signal%20Messenger/limit=1');
  assert.equal(request.options.timeout, 15_000);
  assert.match(request.options.headers['User-Agent'], /REDDRAGON/);
  const document = ctx.sent.find(item => item.message.document);
  assert.ok(document);
  assert.equal(document.message.document.url, 'https://pool.apk.aptoide.com/signal.apk');
  assert.equal(document.message.fileName, 'Signal Messenger.apk');
  assert.equal(document.message.mimetype, 'application/vnd.android.package-archive');
  assert.match(document.message.caption, /APK DOWNLOAD/);
  assert.match(document.message.caption, /Signal Foundation/);
});

test('.apkinfo returns app details without sending the binary', async () => {
  axios.get = async () => ({ data: { datalist: { list: [aptoideApp()] } } });
  const ctx = context('apkinfo', ['Signal']);
  await apk.run(ctx);
  assert.ok(ctx.sent.some(item => item.message.edit && /APK INFORMATION/.test(item.message.text)));
  assert.equal(ctx.sent.some(item => item.message.document), false);
});

test('APK command displays usage and does not call Aptoide for an empty search', async () => {
  axios.get = async () => { throw new Error('should not be called'); };
  const ctx = context('apk', []);
  await apk.run(ctx);
  assert.match(ctx.sent[0].message.text, /Usage: \.apk <app name>/);
});

test('APK downloader rejects non-Aptoide URLs and can fall back to the alternate provider path', async () => {
  assert.equal(apk.normalizeAptoideUrl('https://example.com/app.apk'), null);
  assert.equal(apk.normalizeAptoideUrl('javascript:alert(1)'), null);
  assert.equal(apk.getDownloadUrl({ file: {
    path_alt: 'https://example.com/not-aptoide.apk',
    path: 'http://cdn.aptoide.com/real.apk'
  } }), 'https://cdn.aptoide.com/real.apk');
  assert.equal(apk.safeApkFileName('../../Signal:Messenger.apk'), '.._.._Signal_Messenger.apk');
});

test('oversized APK is not sent as a document', async () => {
  axios.get = async () => ({ data: { datalist: { list: [aptoideApp({ size: 250 * 1024 * 1024 })] } } });
  const ctx = context('apkdownload', ['Large Game']);
  await apk.run(ctx);
  assert.equal(ctx.sent.some(item => item.message.document), false);
  assert.ok(ctx.sent.some(item => /APK TOO LARGE/.test(item.message.text || '')));
});
