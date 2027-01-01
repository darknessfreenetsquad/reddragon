'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

const BUILD_ENDPOINT = 'https://api.lodearink.name.ng/web2apkv2/build';
const REQUEST_TIMEOUT_MS = 205000;
const COOLDOWN_MS = 45000;
const lastBuildByUser = new Map();

function cleanText(value, max = 80) {
  return String(value ?? '').replace(/[\\r\\n]+/g, ' ').trim().slice(0, max);
}

function parseWebsite(value) {
  let url;
  try {
    url = new URL(String(value || '').trim());
  } catch (_) {
    throw new Error('Enter a valid website URL, including https://.');
  }

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Only HTTP and HTTPS website links are supported.');
  }
  if (url.username || url.password) {
    throw new Error('Website URLs containing login credentials are not accepted.');
  }

  const host = url.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host === '0.0.0.0' ||
    host === '::1' ||
    /^(127\\.|10\\.|192\\.168\\.|169\\.254\\.|172\\.(1[6-9]|2[0-9]|3[01])\\.)/.test(host)
  ) {
    throw new Error('Private or local network addresses cannot be converted.');
  }

  url.hash = '';
  return url;
}

function appNameFromUrl(url) {
  const label = url.hostname.replace(/^www\\./i, '').split('.')[0];
  const name = label.replace(/[-_]+/g, ' ').replace(/[^a-z0-9 ]/gi, '').trim();
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : 'Website App';
}

function packageFromUrl(url) {
  const parts = url.hostname.toLowerCase().replace(/^www\\./, '').split('.')
    .map(part => part.replace(/[^a-z0-9]/g, ''))
    .filter(Boolean);
  let app = parts[0] || 'website';
  if (!/^[a-z]/.test(app)) app = 'site' + app;
  return 'com.web2apk.' + app.slice(0, 35);
}

async function updateProgress(socket, from, wait, text, msg) {
  if (wait?.key) {
    try {
      await socket.sendMessage(from, { text, edit: wait.key }, { quoted: msg });
      return;
    } catch (_) {}
  }
  await socket.sendMessage(from, { text }, { quoted: msg });
}

module.exports = {
  commands: ['webtoapk'],
  async run(ctx) {
    const { socket, from, msg, args = [], prefix = '.', footer, senderNumber, isOwner } = ctx;
    const input = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();

    if (!isOwner) {
      await socket.sendMessage(from, {
        text: redDragon('WEB2APK', ['This build command is restricted to the bot owner to prevent API abuse.'], footer)
      }, { quoted: msg });
      return;
    }

    if (!input) {
      await socket.sendMessage(from, {
        text: redDragon('WEB2APK BUILDER', [
          'Convert a website into an Android APK.',
          `Usage: ${prefix}webtoapk <website URL>`,
          `Example: ${prefix}webtoapk https://example.com`,
          'The app name and Android package are generated automatically.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    const firstSpace = input.search(/\\s/);
    const rawUrl = firstSpace === -1 ? input : input.slice(0, firstSpace);
    const requestedName = firstSpace === -1 ? '' : input.slice(firstSpace).trim();

    let website;
    try {
      website = parseWebsite(rawUrl);
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('WEB2APK INVALID URL', [error.message], footer)
      }, { quoted: msg });
      return;
    }

    const userKey = String(senderNumber || from);
    const now = Date.now();
    const previous = lastBuildByUser.get(userKey) || 0;
    if (now - previous < COOLDOWN_MS) {
      const seconds = Math.ceil((COOLDOWN_MS - (now - previous)) / 1000);
      await socket.sendMessage(from, {
        text: redDragon('WEB2APK COOLDOWN', [`Please wait ${seconds} seconds before starting another build.`], footer)
      }, { quoted: msg });
      return;
    }
    lastBuildByUser.set(userKey, now);
    if (lastBuildByUser.size > 200) {
      for (const [key, time] of lastBuildByUser) {
        if (now - time > COOLDOWN_MS * 4) lastBuildByUser.delete(key);
      }
    }

    const appName = cleanText(requestedName, 50) || appNameFromUrl(website);
    const packageName = packageFromUrl(website);
    let wait;

    try {
      await socket.sendMessage(from, { react: { text: '📦', key: msg?.key } }).catch(() => {});
      wait = await socket.sendMessage(from, {
        text: redDragon('WEB2APK BUILD', [
          `Website: ${website.href}`,
          `App name: ${appName}`,
          `Package: ${packageName}`,
          'Submitting your Android build. This can take a few minutes…'
        ], footer)
      }, { quoted: msg });

      const { data } = await axios.post(BUILD_ENDPOINT, {
        url: website.href,
        name: appName,
        package: packageName,
        versionName: '1.0.0',
        versionCode: 1,
        splash: true,
        splashType: 'pulse',
        splashText: appName,
        splashSubtitle: 'Loading',
        splashBg: '#000000',
        splashFg: '#FFFFFF',
        splashMs: 2500,
        header: true,
        headerText: appName,
        headerBg: '#000000',
        headerFg: '#FFFFFF',
        orientation: 'portrait',
        js: true,
        zoom: false,
        permissions: ['INTERNET', 'ACCESS_NETWORK_STATE'],
        wait: true,
        timeout: 150
      }, {
        timeout: REQUEST_TIMEOUT_MS,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'REDDRAGON-Web2APK/1.0'
        },
        maxContentLength: 1024 * 1024,
        maxBodyLength: 1024 * 1024
      });

      const downloadUrl = data?.download_url || data?.result?.download_url;
      const ready = data?.success === true || data?.ok === true || data?.status === 'ready' || data?.result?.status === 'ready';
      if (!ready || typeof downloadUrl !== 'string') {
        const detail = cleanText(data?.error || data?.message || data?.result?.error, 180);
        throw new Error(detail && detail !== 'N/A' ? detail : 'The builder did not return a ready APK download link.');
      }

      const safeDownload = new URL(downloadUrl);
      if (safeDownload.protocol !== 'https:') throw new Error('The builder returned an insecure download link.');

      const size = Number(data?.size_bytes || data?.result?.size_bytes);
      const sizeText = Number.isFinite(size) && size > 0 ? `${(size / 1024 / 1024).toFixed(2)} MB` : 'Not provided';
      await updateProgress(socket, from, wait, redDragon('WEB2APK BUILD READY', [
        `App: ${appName}`,
        `Package: ${packageName}`,
        `Build ID: ${cleanText(data?.build_id || data?.result?.id || 'N/A', 80)}`,
        `APK size: ${sizeText}`,
        `Download APK: ${safeDownload.href}`,
        'Install only APKs from websites and developers you trust.'
      ], footer), msg);
      await socket.sendMessage(from, { react: { text: '✅', key: msg?.key } }).catch(() => {});
    } catch (error) {
      const status = error.response?.status;
      const detail = error.code === 'ECONNABORTED'
        ? 'The APK builder timed out. Please try again later.'
        : status
          ? `The APK service returned HTTP ${status}. Please try again later.`
          : cleanText(error.message || 'Unknown build error.', 180);
      console.error('[WEB2APK] Build failed:', status || error.code || '', error.response?.data || error.message);
      await updateProgress(socket, from, wait, redDragon('WEB2APK BUILD FAILED', [detail], footer), msg).catch(() => {});
      await socket.sendMessage(from, { react: { text: '❌', key: msg?.key } }).catch(() => {});
    }
  },
  parseWebsite,
  packageFromUrl
};
