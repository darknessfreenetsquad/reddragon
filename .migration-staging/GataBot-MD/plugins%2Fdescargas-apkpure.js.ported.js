'use strict';

const axios = require('axios');
const { redDragon, cleanFileName } = require('../lib/response-style');

const API_ROOT = 'https://apkpure.com/api/v2';
const MAX_APK_BYTES = 150 * 1024 * 1024;
const MAX_ICON_BYTES = 8 * 1024 * 1024;
const REQUEST_TIMEOUT = 90000;

function cleanText(value, fallback = 'Unknown', maxLength = 120) {
  const text = String(value ?? '').replace(/[\r\n\0-\x1f\x7f]+/g, ' ').trim();
  return (text || fallback).slice(0, maxLength);
}

function isApkPureHost(hostname) {
  const host = String(hostname || '').toLowerCase();
  return host === 'apkpure.com' || host.endsWith('.apkpure.com');
}

function validateApkPureUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch (_) {
    throw new Error('APKPure returned an invalid download link.');
  }
  if (url.protocol !== 'https:' || !isApkPureHost(url.hostname)) {
    throw new Error('APKPure returned a link outside its trusted HTTPS domain.');
  }
  return url.toString();
}

function safeRedirect(options) {
  const host = String(options.hostname || options.host || '').replace(/:\d+$/, '');
  if (!isApkPureHost(host)) {
    throw new Error('APKPure attempted to redirect the download outside its trusted domain.');
  }
}

function approximateSizeBytes(value) {
  const match = String(value || '').match(/([\d.]+)\s*(KB|MB|GB)/i);
  if (!match) return 0;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const unit = match[2].toUpperCase();
  return amount * (unit === 'GB' ? 1024 ** 3 : unit === 'MB' ? 1024 ** 2 : 1024);
}

async function fetchApkPureBinary(url, maxBytes) {
  const safeUrl = validateApkPureUrl(url);
  const response = await axios.get(safeUrl, {
    timeout: REQUEST_TIMEOUT,
    responseType: 'arraybuffer',
    maxContentLength: maxBytes,
    maxBodyLength: maxBytes,
    maxRedirects: 3,
    beforeRedirect: safeRedirect
  });
  const buffer = Buffer.from(response.data || []);
  const contentType = String(response.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (!buffer.length || buffer.length > maxBytes) throw new Error('The provider returned an empty or oversized file.');
  if (contentType.includes('text/html') || contentType.includes('application/json')) {
    throw new Error('The provider returned an error page instead of a file.');
  }
  return { buffer, contentType };
}

module.exports = {
  commands: ['apkp', 'apkpure', 'apkdl'],
  async run(ctx) {
    const { socket, from, msg, args, prefix = '.', footer = '' } = ctx;
    const query = cleanText(Array.isArray(args) ? args.join(' ') : args, '', 160);
    if (!query) {
      await socket.sendMessage(from, {
        text: redDragon('APKPURE SEARCH', [`Usage: ${prefix}apkpure <app name>`, 'Searches APKPure and sends the first matching APK (up to 150 MB).'], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const searchResponse = await axios.get(`${API_ROOT}/search`, {
        timeout: 30000,
        maxContentLength: 4 * 1024 * 1024,
        params: { q: query }
      });
      const results = Array.isArray(searchResponse.data?.results) ? searchResponse.data.results : [];
      const firstResult = results[0];
      if (!firstResult || firstResult.id == null || String(firstResult.id).trim() === '') {
        await socket.sendMessage(from, {
          text: redDragon('NO APKPURE RESULTS', [`No APKPure app matched “${query}”.`], footer)
        }, { quoted: msg });
        return;
      }

      const downloadResponse = await axios.get(`${API_ROOT}/download`, {
        timeout: 30000,
        maxContentLength: 4 * 1024 * 1024,
        params: { id: String(firstResult.id) }
      });
      const app = downloadResponse.data || {};
      const name = cleanText(app.name, cleanText(firstResult.name, 'Android app'), 100);
      const packageName = cleanText(app.package, 'Not provided', 160);
      const lastUpdated = cleanText(app.lastup, 'Not provided', 80);
      const reportedSize = cleanText(app.size, 'Not provided', 40);

      if (approximateSizeBytes(app.size) > MAX_APK_BYTES) {
        await socket.sendMessage(from, {
          text: redDragon('APK TOO LARGE', [`${name} is reported as ${reportedSize}. The maximum supported download size is 150 MB.`], footer)
        }, { quoted: msg });
        return;
      }

      const apkUrl = validateApkPureUrl(app.dllink);
      const { buffer: apkBuffer } = await fetchApkPureBinary(apkUrl, MAX_APK_BYTES);
      if (apkBuffer[0] !== 0x50 || apkBuffer[1] !== 0x4b) {
        throw new Error('The returned file does not appear to be an APK archive.');
      }

      const caption = redDragon('APKPURE APP', [
        `Name: ${name}`,
        `Package: ${packageName}`,
        `Last updated: ${lastUpdated}`,
        `Reported size: ${reportedSize}`,
        'Source: APKPure. Verify the app and publisher before installing.'
      ], footer);

      let iconBuffer = null;
      if (app.icon) {
        try {
          const { buffer, contentType } = await fetchApkPureBinary(app.icon, MAX_ICON_BYTES);
          if (contentType.startsWith('image/')) iconBuffer = buffer;
        } catch (_) {
          // The icon is optional; continue with the APK if it is unavailable.
        }
      }

      if (iconBuffer) {
        await socket.sendMessage(from, { image: iconBuffer, caption }, { quoted: msg });
      } else {
        await socket.sendMessage(from, { text: caption }, { quoted: msg });
      }
      await socket.sendMessage(from, {
        document: apkBuffer,
        mimetype: 'application/vnd.android.package-archive',
        fileName: cleanFileName(`${name}.apk`, 'application.apk'),
        caption: 'APK download complete. Install only if you trust the source and publisher.'
      }, { quoted: msg });
    } catch (error) {
      console.error('APKPure command failed:', error?.message || error);
      await socket.sendMessage(from, {
        text: redDragon('APKPURE DOWNLOAD FAILED', ['The APKPure request could not be completed safely. Please try again later.'], footer)
      }, { quoted: msg });
    }
  }
};
