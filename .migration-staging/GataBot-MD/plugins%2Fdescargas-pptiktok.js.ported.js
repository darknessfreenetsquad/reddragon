'use strict';

let responseStylePath = '../lib/response-style';
try {
  require.resolve(responseStylePath);
} catch {
  responseStylePath = '../../lib/response-style';
}
const { redDragon } = require(responseStylePath);

const API_BASE = 'https://api.lolhuman.xyz/api/pptiktok/';
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const USERNAME_PATTERN = /^[A-Za-z0-9._]{1,30}$/;

function themedMessage(title, lines) {
  return redDragon(title, lines);
}

async function readLimitedBody(response, limit) {
  const reader = response.body && response.body.getReader();
  if (!reader) throw new Error('The API returned an empty response.');

  const chunks = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > limit) {
      await reader.cancel();
      throw new Error('The API response exceeded the size limit.');
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks, totalBytes);
}

module.exports = {
  commands: ['tiktokfoto', 'tiktokphoto'],

  async run(ctx) {
    const { socket, from, msg, args, prefix } = ctx;
    const username = Array.isArray(args) ? String(args[0] || '').replace(/^@/, '') : '';

    if (!username || !USERNAME_PATTERN.test(username)) {
      await socket.sendMessage(from, {
        text: themedMessage('TikTok profile photo', [
          `Usage: ${prefix || '.'}tiktokfoto <username>`,
          'Use a username containing only letters, numbers, periods, or underscores.'
        ])
      }, { quoted: msg });
      return;
    }

    // The original integration requires a third-party Lolhuman API key.
    // Keep the key in server configuration and never include it in messages or logs.
    const apiKey = process.env.LOLHUMAN_API_KEY;
    if (!apiKey) {
      await socket.sendMessage(from, {
        text: themedMessage('Downloader not configured', [
          'The operator must set LOLHUMAN_API_KEY before this command can be used.'
        ])
      }, { quoted: msg });
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const endpoint = new URL(encodeURIComponent(username), API_BASE);
      endpoint.searchParams.set('apikey', apiKey);

      const response = await fetch(endpoint, { signal: controller.signal });
      if (!response.ok) throw new Error('The downloader service returned an error.');

      const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!contentType.startsWith('image/')) {
        // Do not follow URLs supplied in an API response or forward unexpected content.
        throw new Error('The downloader service did not return an image.');
      }

      const declaredLength = Number(response.headers.get('content-length') || 0);
      if (declaredLength > MAX_IMAGE_BYTES) {
        throw new Error('The returned image exceeded the size limit.');
      }
      const image = await readLimitedBody(response, MAX_IMAGE_BYTES);
      if (!image.length) throw new Error('The downloader service returned an empty image.');

      await socket.sendMessage(from, {
        image,
        caption: themedMessage('TikTok profile photo', [`Username: @${username}`])
      }, { quoted: msg });
    } catch (error) {
      // Do not log request URLs: they contain the configured API key.
      await socket.sendMessage(from, {
        text: themedMessage('TikTok photo download failed', [
          'The external downloader could not provide a usable image. Please try again later.'
        ])
      }, { quoted: msg });
    } finally {
      clearTimeout(timeout);
    }
  }
};
