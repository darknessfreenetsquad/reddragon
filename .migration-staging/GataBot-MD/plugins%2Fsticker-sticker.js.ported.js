'use strict';

const axios = require('axios');
const dns = require('dns');
const https = require('https');
const net = require('net');
const config = require('../config');
const { redDragon } = require('../lib/response-style');
const { readMedia } = require('./converter');
const { toSticker, addExif } = require('../lib/sticker');

const MAX_MEDIA_BYTES = 20 * 1024 * 1024;
const MAX_VIDEO_SECONDS = 6;
const IMAGE_EXTENSIONS = /\.(?:jpe?g|png|gif|webp)$/i;
const IPV4_BLOCKS = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4]
].map(([address, prefix]) => ({ address: ipv4ToNumber(address), mask: (0xffffffff << (32 - prefix)) >>> 0 }));

function ipv4ToNumber(address) {
  return address.split('.').reduce((value, octet) => ((value << 8) | Number(octet)) >>> 0, 0);
}

function isPublicIPv4(address) {
  if (net.isIPv4(address) !== 4) return false;
  const value = ipv4ToNumber(address);
  return !IPV4_BLOCKS.some(({ address: base, mask }) => (value & mask) === (base & mask));
}

function publicIPv4Lookup(hostname, options, callback) {
  dns.lookup(hostname, { all: true, verbatim: true, family: 4 }, (error, records) => {
    if (error) return callback(error);
    const record = records.find(({ address }) => isPublicIPv4(address));
    if (!record) return callback(new Error('The image host did not resolve to a public IPv4 address.'));

    if (options && options.all) return callback(null, [record]);
    return callback(null, record.address, 4);
  });
}

async function fetchRemoteImage(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Provide a valid HTTPS image URL or reply to an image.');
  }

  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) {
    throw new Error('Only direct HTTPS image links on the standard secure port are supported.');
  }
  if (net.isIP(url.hostname) || !IMAGE_EXTENSIONS.test(url.pathname)) {
    throw new Error('Use a domain-based HTTPS URL ending in JPG, PNG, GIF, or WebP.');
  }

  const agent = new https.Agent({ lookup: publicIPv4Lookup, maxSockets: 1, keepAlive: false });
  try {
    const response = await axios.get(url.toString(), {
      responseType: 'arraybuffer',
      timeout: 30000,
      maxContentLength: MAX_MEDIA_BYTES,
      maxBodyLength: MAX_MEDIA_BYTES,
      maxRedirects: 0,
      validateStatus: status => status >= 200 && status < 300,
      httpsAgent: agent,
      proxy: false,
      headers: { Accept: 'image/jpeg,image/png,image/gif,image/webp' }
    });

    const mime = String(response.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (!mime.startsWith('image/')) throw new Error('The URL did not return an image.');

    const buffer = Buffer.from(response.data);
    if (!buffer.length) throw new Error('The image URL returned an empty file.');
    if (buffer.length > MAX_MEDIA_BYTES) throw new Error('Image exceeds the 20 MB limit.');
    return { buffer, mime, type: 'remoteImage' };
  } finally {
    agent.destroy();
  }
}

function quotedVideoDuration(msg) {
  const current = msg?.message || {};
  const contextInfo = current.extendedTextMessage?.contextInfo ||
    current.imageMessage?.contextInfo ||
    current.videoMessage?.contextInfo ||
    current.documentMessage?.contextInfo || {};
  return current.videoMessage?.seconds ?? contextInfo.quotedMessage?.videoMessage?.seconds;
}

async function loadStickerMedia(msg, args) {
  const directUrl = Array.isArray(args) ? args.join(' ').trim() : '';
  if (directUrl) return fetchRemoteImage(directUrl);
  return readMedia(msg);
}

module.exports = {
  commands: ['s', 'sticker', 'stiker'],
  async run(ctx) {
    const { socket, from, msg, args, prefix, footer } = ctx;

    try {
      const media = await loadStickerMedia(msg, args);
      const isVideo = media.type === 'videoMessage' || /^video\//i.test(media.mime || '');
      const isImage = /^image\//i.test(media.mime || '') ||
        media.type === 'imageMessage' || media.type === 'stickerMessage' || media.type === 'remoteImage';

      if (!isImage && !isVideo) {
        throw new Error(`Reply to an image, video, or sticker, or provide an HTTPS image URL. Example: ${prefix || '.'}sticker`);
      }

      if (isVideo) {
        const seconds = Number(quotedVideoDuration(msg));
        if (Number.isFinite(seconds) && seconds > MAX_VIDEO_SECONDS) {
          throw new Error(`Video stickers are limited to ${MAX_VIDEO_SECONDS} seconds.`);
        }
      }

      await socket.sendMessage(from, {
        text: redDragon('STICKER', ['Creating your sticker…'], footer)
      }, { quoted: msg });

      const image = await toSticker(media.buffer, media.mime);
      const sticker = await addExif(
        image,
        config.BOT_NAME || 'Red Mini',
        config.OWNER_NAME || 'Red Dragon'
      );
      await socket.sendMessage(from, { sticker }, { quoted: msg });
    } catch (error) {
      console.error('[STICKER] Conversion failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('STICKER FAILED', [error.message || 'Could not create a sticker from that media.'], footer)
      }, { quoted: msg });
    }
  }
};
