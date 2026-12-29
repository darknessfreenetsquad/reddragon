'use strict';

const axios = require('axios');
const { redDragon, cleanFileName } = require('../lib/response-style');

const SEARCH_BASE = 'https://ws75.aptoide.com/api/7/apps/search/query=';
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_APK_SIZE_BYTES = 200 * 1024 * 1024;
const APTOIDE_HOST = 'aptoide.com';

function cleanText(value, max = 180) {
  return String(value ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, max) || 'N/A';
}

function formatSize(bytes) {
  const size = Number(bytes);
  return Number.isFinite(size) && size > 0 ? (size / 1_048_576).toFixed(2) : '?';
}

function formatRating(value) {
  const rating = Number(value);
  return Number.isFinite(rating) && rating >= 0 ? rating.toFixed(1) : 'N/A';
}

function normalizeAptoideUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    const host = url.hostname.toLowerCase();
    if (host !== APTOIDE_HOST && !host.endsWith('.' + APTOIDE_HOST)) return null;
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    // Aptoide may return legacy HTTP download links; upgrade them before sending.
    url.protocol = 'https:';
    return url.toString();
  } catch (_) {
    return null;
  }
}

function getDownloadUrl(app) {
  for (const candidate of [app?.file?.path_alt, app?.file?.path]) {
    const url = normalizeAptoideUrl(candidate);
    if (url) return url;
  }
  return null;
}

function appDetails(app) {
  return [
    `Name: ${cleanText(app?.name, 100)}`,
    `Size: ${formatSize(app?.size)} MB`,
    `Package: ${cleanText(app?.package, 140)}`,
    `Developer: ${cleanText(app?.developer?.name, 120)}`,
    `Rating: ${formatRating(app?.stats?.rating?.avg)}`,
    'Source: Aptoide'
  ];
}

function safeApkFileName(name) {
  const base = cleanFileName(cleanText(name, 100).replace(/\.apk$/i, ''), 'application');
  return `${base || 'application'}.apk`;
}

async function updateProgress(socket, from, wait, text, msg) {
  if (wait?.key) {
    try {
      await socket.sendMessage(from, { text, edit: wait.key }, { quoted: msg });
      return;
    } catch (_) {
      // Some Baileys-compatible hosts do not support message editing.
    }
  }
  await socket.sendMessage(from, { text }, { quoted: msg });
}

module.exports = {
  commands: ['apk', 'apkdl', 'getapk', 'getapp', 'appdl', 'playstore', 'apkdownload', 'apkinfo'],
  async run(ctx) {
    const { socket, from, msg, args = [], command, prefix = '.', footer } = ctx;
    const query = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
    if (!query) {
      await socket.sendMessage(from, {
        text: redDragon('APK SEARCH', [`Usage: ${prefix}apk <app name>`, `Example: ${prefix}apk WhatsApp`], footer)
      }, { quoted: msg });
      return;
    }
    if (query.length > 120) {
      await socket.sendMessage(from, {
        text: redDragon('APK SEARCH', ['Please keep the app search under 120 characters.'], footer)
      }, { quoted: msg });
      return;
    }

    let wait;
    try {
      await socket.sendMessage(from, { react: { text: '📦', key: msg?.key } }).catch(() => {});
      wait = await socket.sendMessage(from, {
        text: redDragon('APK SEARCH', [`Searching Aptoide for ${cleanText(query, 120)}…`], footer)
      }, { quoted: msg });

      const endpoint = `${SEARCH_BASE}${encodeURIComponent(query)}/limit=1`;
      const { data } = await axios.get(endpoint, {
        timeout: REQUEST_TIMEOUT_MS,
        headers: { 'User-Agent': 'Mozilla/5.0 REDDRAGON/2.0.2' }
      });
      const app = data?.datalist?.list?.[0];
      if (!app) {
        await updateProgress(socket, from, wait,
          redDragon('APK NOT FOUND', [`No Aptoide result was found for “${cleanText(query, 120)}”.`], footer), msg);
        return;
      }

      const details = appDetails(app);
      if (command === 'apkinfo') {
        await updateProgress(socket, from, wait, redDragon('APK INFORMATION', details, footer), msg);
        return;
      }

      const downloadUrl = getDownloadUrl(app);
      if (!downloadUrl) {
        await updateProgress(socket, from, wait,
          redDragon('APK DOWNLOAD UNAVAILABLE', [
            `Aptoide did not provide a supported HTTPS download link for ${cleanText(app.name, 100)}.`,
            'Only Aptoide-hosted download links are accepted.'
          ], footer), msg);
        return;
      }

      const appSize = Number(app.size);
      if (Number.isFinite(appSize) && appSize > MAX_APK_SIZE_BYTES) {
        await updateProgress(socket, from, wait,
          redDragon('APK TOO LARGE', ['This host accepts APK files up to 200 MB.'], footer), msg);
        return;
      }

      await updateProgress(socket, from, wait,
        redDragon('APK FOUND', [`${cleanText(app.name, 100)} — sending…`], footer), msg);
      await socket.sendMessage(from, {
        document: { url: downloadUrl },
        fileName: safeApkFileName(app.name),
        mimetype: 'application/vnd.android.package-archive',
        caption: redDragon('APK DOWNLOAD', [
          ...details,
          'Install only apps from sources you trust.'
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[APK] Aptoide search/download failed:', error.message);
      const detail = error.code === 'ECONNABORTED'
        ? 'Aptoide took too long to respond. Please try again.'
        : 'Aptoide is unavailable or the APK could not be sent. Please try again later.';
      await updateProgress(socket, from, wait,
        redDragon('APK REQUEST FAILED', [detail], footer), msg).catch(() => {});
    }
  },
  normalizeAptoideUrl,
  getDownloadUrl,
  safeApkFileName,
  formatSize,
  formatRating
};
