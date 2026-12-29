'use strict';

const { redDragon, cleanFileName } = require('../lib/response-style');

const API_URL = 'https://api.dorratz.com/v2/apk-dl';
const MAX_QUERY_LENGTH = 120;
const REQUEST_TIMEOUT_MS = 15_000;

function isHttpsUrl(value) {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

async function sendText(socket, from, msg, title, lines) {
  return socket.sendMessage(from, {
    text: redDragon(title, lines)
  }, { quoted: msg });
}

module.exports = {
  commands: ['apk2', 'apkdl2', 'modapk2'],

  async run(ctx) {
    const {
      socket,
      from,
      msg,
      args = [],
      prefix = '.',
      isGroup
    } = ctx;

    if (!isGroup) {
      return sendText(socket, from, msg, 'Group only', [
        'This command can only be used in a group chat.'
      ]);
    }

    const query = Array.isArray(args) ? args.join(' ').trim() : '';
    if (!query) {
      return sendText(socket, from, msg, 'APK download', [
        `Enter the app name to search for. Example: ${prefix}apk2 Clash Royale`
      ]);
    }

    if (query.length > MAX_QUERY_LENGTH) {
      return sendText(socket, from, msg, 'APK download', [
        `Please keep the app name under ${MAX_QUERY_LENGTH} characters.`
      ]);
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      let response;

      try {
        const url = new URL(API_URL);
        url.searchParams.set('text', query);
        response = await fetch(url, { signal: controller.signal });
      } finally {
        clearTimeout(timeout);
      }

      if (!response.ok) {
        return sendText(socket, from, msg, 'APK download', [
          'The APK search service could not complete the request. Please try again later.'
        ]);
      }

      const result = await response.json();
      const name = typeof result.name === 'string' && result.name.trim()
        ? result.name.trim()
        : query;
      const apkUrl = result.dllink;
      const iconUrl = result.icon;

      if (!isHttpsUrl(apkUrl)) {
        return sendText(socket, from, msg, 'APK download', [
          'The search service did not return a valid secure APK download link.'
        ]);
      }

      const details = redDragon('APK download', [
        `Name: ${name}`,
        result.size ? `Size: ${result.size}` : '',
        result.package ? `Package: ${result.package}` : '',
        result.lastUpdate ? `Last updated: ${result.lastUpdate}` : '',
        'The APK file will be sent next. Only install apps from sources you trust.'
      ]);

      if (isHttpsUrl(iconUrl)) {
        await socket.sendMessage(from, {
          image: { url: iconUrl },
          caption: details
        }, { quoted: msg });
      } else {
        await socket.sendMessage(from, {
          text: details
        }, { quoted: msg });
      }

      return socket.sendMessage(from, {
        document: { url: apkUrl },
        mimetype: 'application/vnd.android.package-archive',
        fileName: `${cleanFileName(name, 'app')}.apk`,
        caption: ''
      }, { quoted: msg });
    } catch {
      return sendText(socket, from, msg, 'APK download', [
        'The APK could not be retrieved. Check the app name and try again later.'
      ]);
    }
  }
};
