'use strict';

const { sticker } = require('../lib/sticker');
const { redDragon } = require('../lib/response-style');

const commands = [
  'emojimix',
  'emogimix',
  'combinaremojis',
  'crearemoji',
  'emojismix',
  'emogismix'
];

const TENOR_API = 'https://tenor.googleapis.com/v2/featured';
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 12_000;
const COOLDOWN_MS = 5_000;
const cooldownByChat = new Map();
const MAX_TRACKED_CHATS = 512;

function reply(ctx, title, lines) {
  return ctx.socket.sendMessage(ctx.from, {
    text: redDragon(title, lines, ctx.footer)
  }, { quoted: ctx.msg });
}

function isTenorMediaUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' &&
      (url.hostname === 'tenor.com' || url.hostname.endsWith('.tenor.com'));
  } catch {
    return false;
  }
}

function allowRequest(chat) {
  const now = Date.now();
  for (const [key, sentAt] of cooldownByChat) {
    if (now - sentAt >= COOLDOWN_MS) cooldownByChat.delete(key);
  }
  if (cooldownByChat.has(chat) && now - cooldownByChat.get(chat) < COOLDOWN_MS) return false;
  if (cooldownByChat.size >= MAX_TRACKED_CHATS) {
    const oldestChat = cooldownByChat.keys().next().value;
    if (oldestChat !== undefined) cooldownByChat.delete(oldestChat);
  }
  cooldownByChat.set(chat, now);
  return true;
}

async function fetchJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (!response.ok) throw new Error('Tenor request failed.');
  return response.json();
}

async function downloadTenorImage(url) {
  if (!isTenorMediaUrl(url)) throw new Error('Unexpected media host.');

  const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (!response.ok || !response.body || !isTenorMediaUrl(response.url)) {
    throw new Error('Sticker image download failed.');
  }

  const mime = (response.headers.get('content-type') || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(mime)) {
    throw new Error('Tenor returned an unsupported image type.');
  }

  const declaredLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_IMAGE_BYTES) {
    throw new Error('Sticker image exceeds the size limit.');
  }

  const chunks = [];
  let total = 0;
  for await (const chunk of response.body) {
    total += chunk.length;
    if (total > MAX_IMAGE_BYTES) {
      await response.body.cancel().catch(() => {});
      throw new Error('Sticker image exceeds the size limit.');
    }
    chunks.push(chunk);
  }
  if (!total) throw new Error('Tenor returned an empty image.');
  return Buffer.concat(chunks, total);
}

module.exports = {
  commands,

  async run(ctx) {
    const { socket, from, msg, args = [], prefix = '' } = ctx;
    if (!socket || typeof socket.sendMessage !== 'function' || !from || !msg) return;

    const input = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
    const pair = input.split('+').map(value => value.trim());
    if (pair.length !== 2 || !pair[0] || !pair[1] ||
        [...pair[0]].length > 40 || [...pair[1]].length > 40) {
      await reply(ctx, 'EMOJI MIX', [
        `Use two emojis separated by a plus sign: ${prefix}emojimix 😺+😆`,
        'Each side must contain 1–40 characters.'
      ]);
      return;
    }

    const apiKey = process.env.TENOR_API_KEY;
    if (!apiKey) {
      await reply(ctx, 'EMOJI MIX UNAVAILABLE', [
        'Set TENOR_API_KEY in the bot environment to enable Tenor emoji mixes.',
        'The original source contained a hard-coded key; it is intentionally not reused.'
      ]);
      return;
    }

    if (!allowRequest(from)) return;

    try {
      const query = new URLSearchParams({
        key: apiKey,
        contentfilter: 'high',
        media_filter: 'png_transparent',
        component: 'proactive',
        collection: 'emoji_kitchen_v5',
        q: `${pair[0]}_${pair[1]}`
      });
      const data = await fetchJson(`${TENOR_API}?${query.toString()}`);
      const result = Array.isArray(data.results) ? data.results[0] : null;
      if (!result || !result.url) {
        await reply(ctx, 'NO EMOJI MIX FOUND', ['Try a different emoji combination.']);
        return;
      }

      // Send only the first result, avoiding the source's unbounded result loop.
      const image = await downloadTenorImage(result.url);
      const webp = await sticker(image, null, 'Red Dragon', 'RedDragon');
      await socket.sendMessage(from, { sticker: webp }, { quoted: msg });
    } catch {
      await reply(ctx, 'EMOJI MIX FAILED', [
        'Tenor could not provide this mix right now. Please try again later.'
      ]);
    }
  }
};
