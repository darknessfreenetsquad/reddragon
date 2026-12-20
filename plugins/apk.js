'use strict';

const dfsApi = require('../lib/dfs-api');
const { redDragon, cleanFileName } = require('../lib/response-style');

function clean(value, max = 150) {
  return String(value || 'Unknown').replace(/[\\r\\n]+/g, ' ').trim().slice(0, max);
}
function packageArg(args) {
  return (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
}

module.exports = {
  commands: ['apk', 'apkinfo', 'apkdownload', 'apk2', 'apkdl2', 'modapk2'],
  async run(ctx) {
    const { socket, from, msg, args, command, footer } = ctx;
    const value = packageArg(args);
    const directDownload = ['apk2', 'apkdl2', 'modapk2'].includes(command);
    if (!value) {
      await socket.sendMessage(from, { text: redDragon('APTOIDE APK', [
        '.apk <app name>  Search apps',
        '.apkinfo <package.name>  App details',
        '.apkdownload <package.name>  Download APK'
      ], footer) }, { quoted: msg });
      return;
    }
    await socket.sendMessage(from, { react: { text: '📦', key: msg.key } }).catch(() => {});
    try {
      if (command === 'apk' || directDownload) {
        const payload = await dfsApi.get('/api/v1/apk/search', { q: value, limit: 8 });
        const apps = Array.isArray(payload.results) ? payload.results : [];
        if (directDownload) {
          const selected = apps[0];
          if (!selected?.package) throw new Error('No matching app was found. Try a more exact app name.');
          const details = await dfsApi.get('/api/v1/apk/details', { package: selected.package });
          const pkg = clean(details.package, 100);
          if (pkg === 'Unknown') throw new Error('App details were unavailable.');
          const file = await dfsApi.getBinary('/api/v1/apk/download', { package: pkg }, { timeout: 120000, maxBytes: 200 * 1024 * 1024 });
          await socket.sendMessage(from, { document: file.buffer, mimetype: 'application/vnd.android.package-archive', fileName: cleanFileName(clean(details.name || selected.name, 80) + '.apk', 'application.apk'), caption: redDragon('APK DOWNLOAD COMPLETE', ['App: ' + clean(details.name || selected.name), 'Package: ' + pkg, 'File size: ' + Math.round(file.buffer.length / 1024 / 1024) + ' MB'], footer) }, { quoted: msg });
          return;
        }
        const lines = apps.length ? apps.map((app, index) =>
          (index + 1) + '. *' + clean(app.name, 80) + '*\nPackage: ' + clean(app.package, 100) +
          '\nVersion: ' + clean(app.version) + ' | Size: ' + clean(app.size) +
          '\nDeveloper: ' + clean(app.developer)
        ) : ['No Aptoide apps found.'];
        lines.push('Use .apkinfo <package.name> for details or .apkdownload <package.name> to download.');
        await socket.sendMessage(from, { text: redDragon('APTOIDE SEARCH RESULTS', lines, footer) }, { quoted: msg });
        return;
      }
      if (command === 'apkinfo') {
        const app = await dfsApi.get('/api/v1/apk/details', { package: value });
        await socket.sendMessage(from, { text: redDragon('APTOIDE APP DETAILS', [
          'Name: ' + clean(app.name), 'Package: ' + clean(app.package, 100),
          'Version: ' + clean(app.version), 'Size: ' + clean(app.size),
          'Developer: ' + clean(app.developer), 'Downloads: ' + clean(app.downloads),
          'Rating: ' + clean(app.rating), 'Malware rank: ' + clean(app.malware),
          'Download: .apkdownload ' + clean(app.package, 100)
        ], footer) }, { quoted: msg });
        return;
      }
      const details = await dfsApi.get('/api/v1/apk/details', { package: value });
      const pkg = clean(details.package, 100);
      if (pkg === 'Unknown') throw new Error('Aptoide did not return the package name.');
      const file = await dfsApi.getBinary('/api/v1/apk/download', { package: pkg }, { timeout: 120000, maxBytes: 200 * 1024 * 1024 });
      await socket.sendMessage(from, {
        document: file.buffer, mimetype: 'application/vnd.android.package-archive',
        fileName: cleanFileName(clean(details.name, 80) + '.apk', 'application.apk'),
        caption: redDragon('APK DOWNLOAD COMPLETE', ['App: ' + clean(details.name), 'Provider: Aptoide', 'Package: ' + pkg], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[APK] Download/search operation failed:', error.message);
      await socket.sendMessage(from, { text: redDragon('APK REQUEST FAILED', [String(error.message || 'Unknown error').replace(/[\\r\\n]+/g, ' ').slice(0, 180), 'Check DFS_API_BASE_URL, backend route status, and app/package name.'], footer) }, { quoted: msg });
    }
  }
};
