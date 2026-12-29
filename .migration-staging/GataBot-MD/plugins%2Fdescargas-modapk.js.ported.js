'use strict';

const dfsApi = require('../../lib/dfs-api');
const { redDragon, cleanFileName } = require('../../lib/response-style');

function clean(value, max = 140) {
  return String(value || 'Unknown').replace(/[\r\n]+/g, ' ').trim().slice(0, max);
}

function queryText(args) {
  return (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
}

function sizeInMiB(value) {
  const match = String(value || '').trim().match(/([\d.]+)\s*(GB|GiB|MB|MiB|KB|KiB)?/i);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount < 0) return null;
  const unit = String(match[2] || 'MB').toUpperCase();
  if (unit.startsWith('G')) return amount * 1024;
  if (unit.startsWith('K')) return amount / 1024;
  return amount;
}

module.exports = {
  // The original `apk` alias belongs to the existing APK plugin; use a numbered alias family.
  commands: ['apkmod2', 'modapk2', 'dapk2', 'aptoide2', 'aptoidedl2'],
  async run(ctx) {
    const { socket, from, msg, args, prefix = '.', footer = '' } = ctx;
    const query = queryText(args);

    if (!query) {
      await socket.sendMessage(from, {
        text: redDragon('APK DOWNLOAD', [
          'Usage: ' + prefix + 'apkmod2 <app name>',
          'Searches Aptoide and sends the first matching APK.',
          'Only install APK files from sources you trust.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, { react: { text: '📦', key: msg.key } }).catch(() => {});

    try {
      const payload = await dfsApi.get('/api/v1/apk/search', { q: query, limit: 8 });
      const results = Array.isArray(payload.results) ? payload.results : [];
      const selected = results[0];
      if (!selected || !selected.package) {
        throw new Error('No matching app with a package identifier was found.');
      }

      const details = await dfsApi.get('/api/v1/apk/details', { package: selected.package });
      const pkg = clean(details.package || selected.package, 100);
      if (pkg === 'Unknown') throw new Error('The provider did not return an app package identifier.');

      const appName = clean(details.name || selected.name, 100);
      const size = clean(details.size || selected.size);
      const estimatedMiB = sizeInMiB(size);
      if (estimatedMiB !== null && estimatedMiB > 200) {
        await socket.sendMessage(from, {
          text: redDragon('APK NOT SENT', [
            'The reported file size (' + size + ') exceeds the 200 MiB download limit.'
          ], footer)
        }, { quoted: msg });
        return;
      }

      const file = await dfsApi.getBinary('/api/v1/apk/download', { package: pkg }, {
        timeout: 120000,
        maxBytes: 200 * 1024 * 1024
      });

      await socket.sendMessage(from, {
        document: file.buffer,
        mimetype: 'application/vnd.android.package-archive',
        fileName: cleanFileName(appName + '.apk', 'application.apk'),
        caption: redDragon('APK DOWNLOAD COMPLETE', [
          'App: ' + appName,
          'Package: ' + pkg,
          'Reported size: ' + size,
          'Provider: Aptoide'
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      console.warn('[apkmod2] Download failed:', error && error.message ? error.message : error);
      await socket.sendMessage(from, {
        text: redDragon('APK DOWNLOAD FAILED', [
          'The app could not be found or downloaded. Please try another search.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
