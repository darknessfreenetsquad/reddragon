'use strict';

const axios = require('axios');
const net = require('net');

// Support both the requested staging location and the eventual plugins/ location.
let redDragon;
try {
  ({ redDragon } = require('../lib/response-style'));
} catch (_) {
  ({ redDragon } = require('../../lib/response-style'));
}

const SEARCH_APIS = [
  'https://api.dorratz.com/v2/pinterest',
  'https://api.siputzx.my.id/api/s/pinterest',
  'https://api.betabotz.eu.org/api/search/pinterest'
];
const MAX_MEDIA_BYTES = 20 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 15000;

function readText(args) {
  return Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
}

function isPinterestLink(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return url.protocol === 'https:' &&
      (host === 'pinterest.com' || host.endsWith('.pinterest.com') || host === 'pin.it');
  } catch (_) {
    return false;
  }
}

function isSafeRemoteURL(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== 'https:' || url.username || url.password) return false;
    if (!host || net.isIP(host)) return false;
    if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return false;
    return true;
  } catch (_) {
    return false;
  }
}

function getConfiguredStellar(ctx) {
  const config = ctx.config || {};
  const apis = config.APIs || config.apis || {};
  const stellar = apis.stellar;
  if (!stellar || typeof stellar.url !== 'string' || typeof stellar.key !== 'string') return null;

  try {
    const base = new URL(stellar.url);
    if (base.protocol !== 'https:' || base.username || base.password) return null;
    return { base: stellar.url.replace(/\/+$/, ''), key: stellar.key };
  } catch (_) {
    return null;
  }
}

async function sendReply(ctx, title, lines) {
  const text = redDragon(title, lines.filter(Boolean), ctx.footer || '');
  await ctx.socket.sendMessage(ctx.from, { text }, { quoted: ctx.msg });
}

async function react(ctx, emoji) {
  if (!ctx.msg || !ctx.msg.key) return;
  try {
    await ctx.socket.sendMessage(ctx.from, {
      react: { text: emoji, key: ctx.msg.key }
    });
  } catch (_) {
    // Reactions are optional and should not prevent the requested operation.
  }
}

async function fetchMedia(url) {
  if (!isSafeRemoteURL(url)) throw new Error('The media URL is not an allowed public HTTPS URL.');

  const response = await axios.get(url, {
    responseType: 'arraybuffer',
    timeout: REQUEST_TIMEOUT_MS,
    maxRedirects: 0,
    maxContentLength: MAX_MEDIA_BYTES,
    maxBodyLength: MAX_MEDIA_BYTES,
    validateStatus: status => status >= 200 && status < 300
  });
  const mime = String(response.headers['content-type'] || '').split(';')[0].toLowerCase();
  if (!mime.startsWith('image/') && !mime.startsWith('video/')) {
    throw new Error('The remote response was not an image or video.');
  }
  const buffer = Buffer.from(response.data);
  if (!buffer.length || buffer.length > MAX_MEDIA_BYTES) throw new Error('The media file is empty or too large.');
  return { buffer, mime };
}

async function downloadPin(ctx, link) {
  const stellar = getConfiguredStellar(ctx);
  if (!stellar) {
    await sendReply(ctx, 'Pinterest', [
      'Link downloads are unavailable because no HTTPS Stellar downloader is configured.',
      'You can still search with a text query.'
    ]);
    return;
  }

  const endpoint = `${stellar.base}/dow/pinterest`;
  const response = await axios.get(endpoint, {
    params: { url: link, key: stellar.key },
    timeout: REQUEST_TIMEOUT_MS,
    maxRedirects: 0,
    validateStatus: status => status >= 200 && status < 300
  });
  const item = response.data && response.data.data;
  if (!item || typeof item.dl !== 'string') throw new Error('No downloadable media was returned.');

  const { buffer, mime } = await fetchMedia(item.dl);
  const isVideo = mime.startsWith('video/');
  const caption = redDragon('Pinterest', [
    item.title || 'Pinterest media',
    `Type: ${isVideo ? 'Video' : 'Image'}`
  ]);
  const content = isVideo
    ? { video: buffer, mimetype: mime, caption }
    : { image: buffer, mimetype: mime, caption };
  await ctx.socket.sendMessage(ctx.from, content, { quoted: ctx.msg });
}

async function searchPinterest(ctx, query) {
  for (const endpoint of SEARCH_APIS) {
    try {
      const response = await axios.get(endpoint, {
        params: endpoint.includes('/v2/') ? { q: query } : { query },
        timeout: REQUEST_TIMEOUT_MS,
        maxRedirects: 0,
        validateStatus: status => status >= 200 && status < 300
      });
      const data = response.data && (response.data.data || response.data);
      if (!Array.isArray(data) || data.length === 0) continue;

      for (const result of data) {
        const imageURL = result && (result.hd || result.image || result.images_url);
        if (!isSafeRemoteURL(imageURL)) continue;

        const { buffer, mime } = await fetchMedia(imageURL);
        if (!mime.startsWith('image/')) continue;
        const caption = redDragon('Pinterest search result', [
          result.title || result.fullname || query,
          `By: ${result.full_name || result.upload_by || result.name || 'Unknown'}`
        ]);
        await ctx.socket.sendMessage(ctx.from, {
          image: buffer,
          mimetype: mime,
          caption
        }, { quoted: ctx.msg });
        return true;
      }
    } catch (_) {
      // Continue to the next public search provider if this one fails.
    }
  }
  return false;
}

async function run(ctx) {
  const query = readText(ctx.args);
  if (!query) {
    await sendReply(ctx, 'Pinterest', [`Usage: ${ctx.prefix || '.'}pinterest <search terms or Pinterest link>`]);
    return;
  }

  await react(ctx, '🔎');
  try {
    if (isPinterestLink(query)) {
      await downloadPin(ctx, query);
      await react(ctx, '✅');
      return;
    }

    const found = await searchPinterest(ctx, query);
    if (!found) {
      await sendReply(ctx, 'Pinterest', ['No matching images were found. Please try another search.']);
      return;
    }
    await react(ctx, '✅');
  } catch (_) {
    await sendReply(ctx, 'Pinterest', ['The request could not be processed. Please try again later.']);
  }
}

module.exports = {
  commands: ['pinterest', 'pinterestdl', 'dlpinterest'],
  async run(ctx) {
    return run(ctx);
  }
};
