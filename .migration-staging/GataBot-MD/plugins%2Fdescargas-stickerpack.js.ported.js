'use strict';

const axios = require('axios');
const net = require('net');
const { sticker } = require('../../lib/sticker');
const settings = require('../../settings');
const { redDragon } = require('../../lib/response-style');

const STICKERPACK_API = 'https://api.akuari.my.id/downloader/stickerpack';
const MAX_STICKERS_PER_COMMAND = 10;
const MEDIA_DELAY_MS = 5000;

function parsePackPage(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  const hostname = url.hostname.toLowerCase().replace(/^www\./, '');
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username || url.password ||
    hostname !== 'getstickerpack.com' ||
    !url.pathname.startsWith('/stickers/')
  ) return null;

  return url.toString();
}

function isPublicHttpUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }

  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return false;
  if (net.isIP(hostname)) return false;
  if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local')) return false;
  return true;
}

function extractMediaUrl(item) {
  if (typeof item === 'string') return isPublicHttpUrl(item) ? item : null;
  if (!item || typeof item !== 'object' || Array.isArray(item)) return null;

  for (const key of ['url', 'image', 'sticker', 'downloadUrl', 'download', 'directUrl']) {
    const value = item[key];
    if (typeof value === 'string' && isPublicHttpUrl(value)) return value;
  }
  return null;
}

function wait(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

module.exports = {
  commands: ['stickerpack'],
  async run(ctx) {
    const { socket, from, msg, args, prefix, footer } = ctx;
    const link = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
    const packPage = parsePackPage(link);

    if (!packPage) {
      await socket.sendMessage(from, {
        text: redDragon('STICKER PACK', [
          `Usage: ${prefix}stickerpack https://getstickerpack.com/stickers/<pack-name>`,
          'Provide a public getstickerpack.com sticker pack page.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const response = await axios.get(STICKERPACK_API, {
        params: { link: packPage },
        timeout: 30000,
        maxContentLength: 2 * 1024 * 1024,
        maxBodyLength: 2 * 1024 * 1024,
        headers: { Accept: 'application/json' }
      });
      const payload = response.data?.result ?? response.data;
      const items = Array.isArray(payload) ? payload : [];
      const mediaUrls = items.map(extractMediaUrl).filter(Boolean).slice(0, MAX_STICKERS_PER_COMMAND);

      if (!mediaUrls.length) {
        await socket.sendMessage(from, {
          text: redDragon('STICKER PACK', ['The provider returned no usable stickers for that pack.'], footer)
        }, { quoted: msg });
        return;
      }

      let sent = 0;
      for (const mediaUrl of mediaUrls) {
        const image = await sticker(null, mediaUrl, settings.packname, settings.author);
        await socket.sendMessage(from, { sticker: image }, { quoted: msg });
        sent += 1;
        if (sent < mediaUrls.length) await wait(MEDIA_DELAY_MS);
      }

      if (items.length > MAX_STICKERS_PER_COMMAND) {
        await socket.sendMessage(from, {
          text: redDragon('STICKER PACK', [`Sent ${sent} stickers. The per-command limit is ${MAX_STICKERS_PER_COMMAND}.`], footer)
        }, { quoted: msg });
      }
    } catch (error) {
      console.error('[STICKERPACK] Download failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('STICKER PACK ERROR', [
          'Unable to retrieve this sticker pack right now. Check the link and try again later.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
