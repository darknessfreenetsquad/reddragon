'use strict';

// Resolve the helper while staged and after installation under plugins/.
const path = require('path');
const fs = require('fs');
const helperPath = fs.existsSync(path.resolve(__dirname, '../lib/response-style.js'))
  ? '../lib/response-style'
  : '../../lib/response-style';
const { redDragon } = require(helperPath);

const API_URL = 'https://api.siputzx.my.id/api/d/igdl';
const MAX_MEDIA_BYTES = 25 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 30_000;

function getInstagramUrl(args) {
  const value = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
  if (!value) return null;

  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  const allowedHosts = new Set(['instagram.com', 'www.instagram.com', 'instagr.am']);
  if (url.protocol !== 'https:' || !allowedHosts.has(host)) return null;
  if (!/^\/(p|reel|reels|tv)\//i.test(url.pathname)) return null;
  return url.toString();
}

async function readLimited(response) {
  const declaredLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_MEDIA_BYTES) {
    throw new Error('Media exceeds the size limit.');
  }
  if (!response.body || typeof response.body.getReader !== 'function') {
    throw new Error('Media response is not stream-readable.');
  }

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_MEDIA_BYTES) {
        await reader.cancel();
        throw new Error('Media exceeds the size limit.');
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, total);
}

function getMediaKind(item, mediaUrl, contentType) {
  const hintedType = String(item.type || '').toLowerCase();
  if (hintedType === 'image' || hintedType === 'video') return hintedType;
  if (contentType.startsWith('image/')) return 'image';
  if (contentType.startsWith('video/')) return 'video';

  const pathname = new URL(mediaUrl).pathname.toLowerCase();
  if (/\.(jpe?g|png|webp|gif)$/.test(pathname)) return 'image';
  if (/\.(mp4|mov|webm|m4v)$/.test(pathname)) return 'video';
  return null;
}

module.exports = {
  commands: ['instagram', 'ig', 'igdl'],

  async run(ctx) {
    const { socket, from, msg, args, prefix = '.' } = ctx;
    const instagramUrl = getInstagramUrl(args);
    if (!instagramUrl) {
      const text = redDragon('Instagram downloader', [
        `Usage: ${prefix}instagram <Instagram post, reel, or video link>`,
        'Only public Instagram links are supported.'
      ]);
      return socket.sendMessage(from, { text }, { quoted: msg });
    }

    try {
      if (typeof fetch !== 'function') {
        throw new Error('This Node.js runtime does not provide global fetch.');
      }

      const apiResponse = await fetch(`${API_URL}?url=${encodeURIComponent(instagramUrl)}`, {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        redirect: 'error',
        headers: { accept: 'application/json' }
      });
      if (!apiResponse.ok) throw new Error('Instagram service returned an error.');

      const payload = await apiResponse.json();
      const item = payload && payload.data && payload.data[0];
      if (!item || typeof item.url !== 'string') {
        throw new Error('No downloadable media was returned.');
      }

      let mediaUrl;
      try {
        mediaUrl = new URL(item.url);
      } catch {
        throw new Error('The service returned an invalid media address.');
      }
      if (mediaUrl.protocol !== 'https:' || !mediaUrl.hostname || mediaUrl.username || mediaUrl.password) {
        throw new Error('The service returned an unsupported media address.');
      }

      const mediaResponse = await fetch(mediaUrl, {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        redirect: 'error'
      });
      if (!mediaResponse.ok) throw new Error('Could not retrieve the media.');

      const contentType = String(mediaResponse.headers.get('content-type') || '').split(';')[0].toLowerCase();
      const kind = getMediaKind(item, mediaUrl.toString(), contentType);
      if (!kind) throw new Error('The returned file is not a supported image or video.');
      if (contentType && !contentType.startsWith(`${kind}/`) && contentType !== 'application/octet-stream') {
        throw new Error('The returned file type does not match its media type.');
      }

      const media = await readLimited(mediaResponse);
      if (!media.length) throw new Error('The returned media is empty.');

      const caption = redDragon('Instagram', ['Downloaded media.']);
      const message = kind === 'image'
        ? { image: media, caption }
        : { video: media, caption };
      return await socket.sendMessage(from, message, { quoted: msg });
    } catch {
      const text = redDragon('Instagram download failed', [
        'The media could not be downloaded. Check that the link is public and try again later.'
      ]);
      return socket.sendMessage(from, { text }, { quoted: msg });
    }
  }
};
