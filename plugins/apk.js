'use strict';

const dfsApi = require('../lib/dfs-api');
const { redDragon, cleanFileName } = require('../lib/response-style');

function clean(value, max = 150) {
  return String(value || 'Unknown').replace(/[\r\n]+/g, ' ').trim().slice(0, max);
}

function packageArg(args) {
  return (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
}

module.exports = {
  commands: ['apk', 'apkinfo', 'apkdownload'],
  async run(ctx) {
    const { socket, from, msg, args, command, footer } = ctx;
    const value = packageArg(args);

    if (!value) {
      await socket.sendMessage(from, {
        text: redDragon('APTOIDE APK', [
          '.apk <app name>  Search apps',
          '.apkinfo <package.name>  App details',
          '.apkdownload <package.name>  Download APK'
        ], footer)
      }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, { react: { text: '📦', key: msg.key } }).catch(() => {});
    try {
      if (command === 'apk') {
        const payload = await dfsApi.get('/api/v1/apk/search', { q: value, limit: 8 });
        const apps = Array.isArray(payload.results) ? payload.results : [];
        const lines = apps.length ? apps.map((app, index) =>
          `${index + 1}. *${clean(app.name, 80)}*\nPackage: ${clean(app.package, 100)}\nVersion: ${clean(app.version)} | Size: ${clean(app.size)}\nDeveloper: ${clean(app.developer)}`
        ) : ['No Aptoide apps found.'];
        lines.push('Use .apkinfo <package.name> for details or .apkdownload <package.name> to download.');
        await socket.sendMessage(from, {
          text: redDragon('APTOIDE SEARCH RESULTS', lines, footer)
        }, { quoted: msg });
        return;
      }

      if (command === 'apkinfo') {
        const app = await dfsApi.get('/api/v1/apk/details', { package: value });
        await socket.sendMessage(from, {
          text: redDragon('APTOIDE APP DETAILS', [
            'Name: ' + clean(app.name),
            'Package: ' + clean(app.package, 100),
            'Version: ' + clean(app.version),
            'Size: ' + clean(app.size),
            'Developer: ' + clean(app.developer),
            'Downloads: ' + clean(app.downloads),
            'Rating: ' + clean(app.rating),
            'Malware rank: ' + clean(app.malware),
            'Download: .apkdownload ' + clean(app.package, 100)
          ], footer)
        }, { quoted: msg });
        return;
      }

      const details = await dfsApi.get('/api/v1/apk/details', { package: value });
      if (!details.downloadUrl) throw new Error('Aptoide did not provide an APK download route.');
      const route = new URL(details.downloadUrl, 'https://dfs-api.invalid');
      const params = Object.fromEntries(route.searchParams.entries());
      const file = await dfsApi.getBinary(route.pathname, params, {
        timeout: 120000,
        maxBytes: 200 * 1024 * 1024
      });
      await socket.sendMessage(from, {
        document: file.buffer,
        mimetype: 'application/vnd.android.package-archive',
        fileName: cleanFileName(clean(details.name, 80) + '.apk', 'application.apk'),
        caption: redDragon('APK DOWNLOAD COMPLETE', [
          'App: ' + clean(details.name),
          'Provider: Aptoide',
          'Package: ' + clean(details.package, 100)
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('APTOIDE APK FAILED', [error.message], footer)
      }, { quoted: msg });
    }
  }
};
