'use strict';

const sharp = require('sharp');

// This plugin maps a small set of exact reactions to public sticker artwork.
// The source used an automatic custom-prefix hook; the target loader exposes
// command names instead, so these trigger words are registered as commands.
const commands = [
  'animada', 'animado', 'contento', 'contenta', 'alegria', 'alegrarse',
  'alegremonos', 'emocionado', 'emocionada', 'feliz', 'lindo', 'linda',
  'carino', 'love', 'corazon', 'bonita', 'bonito', 'llorar', 'yorar',
  'llorando', 'llorare', 'lloremos', 'llorastes', 'lloraste', 'ok', 'de',
  'okey', 'okay', 'estoy', 'deacuerdo', 'papu', 'payaso', '🤡', 'piensa',
  'pensare', 'penso', '🤔', 'risa', 'xd', '😂', '🤣', '🤪'
];

// Keep only HTTPS public image URLs from the source. Device-local content://,
// embedded data images, malformed URLs, and non-HTTPS URLs are intentionally omitted.
const artwork = {
  happy: [
    'https://c.tenor.com/-8qgEEd80skAAAAi/chika.gif',
    'https://c.tenor.com/GLpWclhFs28AAAAi/mine-funny.gif',
    'https://c.tenor.com/KyoAsIz_GH8AAAAi/heat-wave.gif',
    'https://media4.giphy.com/media/5dQQUpPjaZQeQ/giphy.gif?cid=ecf05e47wz1ny77fqnp8gvps730g2edfumud5kz2pqe9wh2o&rid=giphy.gif&ct=g'
  ],
  affection: [
    'https://media1.giphy.com/media/2dQ3FMaMFccpi/giphy.gif?cid=ecf05e476azkdvh2cu7b567gbpgyc6q7qd38pklqp12npygv&rid=giphy.gif&ct=g',
    'https://c.tenor.com/2HJox6Gn7AkAAAAC/anime-hearts.gif',
    'https://c.tenor.com/qK_49TUnuJMAAAAC/love-anime-anime-girl.gif',
    'https://c.tenor.com/DZll3gcSP04AAAAC/love.gif'
  ],
  sad: [
    'https://media1.giphy.com/media/3fmRTfVIKMRiM/giphy.gif?cid=ecf05e47pyhfy4u8g5l7ij4rw7g0t3p46n7316kciee0ozt7&rid=giphy.gif&ct=g',
    'https://media1.giphy.com/media/OPU6wzx8JrHna/giphy.gif?cid=ecf05e47jownk0m3q4bbrmiarbcjyzrvfcldw6fq2cl9qgeo&rid=giphy.gif&ct=g',
    'https://c.tenor.com/iZukxR3qFRQAAAAi/gato-pls-pls-cat.gif'
  ],
  okay: [
    'https://media.makeameme.org/created/uh-ok-5ca824.jpg',
    'https://media1.giphy.com/media/QYwB8ai7mtORGRAxJZ/giphy.gif?cid=ecf05e47onuz2cet71x6d3wizozphrhkow9u7ucskq1uzhkw&rid=giphy.gif&ct=g',
    'https://i.gifer.com/3Pr0.gif'
  ],
  papu: [
    'https://c.tenor.com/ROXgoJcKD3YAAAAd/papu-xd.gif',
    'https://i.ytimg.com/vi/lxjlZ1NZuxo/mqdefault.jpg',
    'https://preview.redd.it/ha8v52geaks81.jpg?auto=webp&s=2944043e7ce648d71ddc8b0a275bc3d0907aa82e'
  ],
  clown: ['https://i.gifer.com/3OO52.gif'],
  thinking: [
    'https://c.tenor.com/BBNrRQkKdcUAAAAi/anime.gif',
    'https://c.tenor.com/OHMxfMcU4eQAAAAi/anime-girl.gif',
    'https://c.tenor.com/7nadUsiwZioAAAAd/satanichia-gabriel-dropout.gif',
    'https://i.pinimg.com/originals/e4/f7/a2/e4f7a2ca99c568e64c1d41f2a61133eb.jpg'
  ],
  laugh: [
    'https://media0.giphy.com/media/65ODCwM00NVmEyLsX3/giphy.gif?cid=ecf05e47p9z5h8ozpdu8cjem55qy6hc6mtjb1tjlyr9usjsy&rid=giphy.gif&ct=g',
    'https://telegra.ph/file/fab0eefe87ef1cd1a3b62.png',
    'https://telegra.ph/file/9c5b41124eb05ed7e8e0f.jpg',
    'https://c.tenor.com/SlyuVaDqEdMAAAAd/lizard-dancing-xd.gif',
    'https://c.tenor.com/n_CQEVKGB1kAAAAC/dead-chat-xd-discord.gif',
    'https://i.gifer.com/99do.gif'
  ]
};

const triggers = [
  { pattern: /^(?:animada|animado|contento|contenta|alegria|alegrarse|alegremonos|emocionado|emocionada|feliz)$/u, media: artwork.happy },
  { pattern: /^(?:lindo|linda|carino|love|corazon|bonita|bonito)$/u, media: artwork.affection },
  { pattern: /^(?:llorar|yorar|llorando|llorare|lloremos|llorastes|lloraste)$/u, media: artwork.sad },
  { pattern: /^(?:ok|de acuerdo|okey|okay|estoy de acuerdo|deacuerdo|👌)$/u, media: artwork.okay },
  { pattern: /^papu$/u, media: artwork.papu },
  { pattern: /^(?:payaso|🤡)$/u, media: artwork.clown },
  { pattern: /^(?:piensa|pensare|penso|🤔)$/u, media: artwork.thinking },
  { pattern: /^(?:risa|xd|😂|🤣|🤪)$/u, media: artwork.laugh }
];

const cooldownByChat = new Map();
const COOLDOWN_MS = 30_000;
const MAX_TRACKED_CHATS = 512;
const MAX_DOWNLOAD_BYTES = 8 * 1024 * 1024;
const MAX_STICKER_BYTES = 1024 * 1024;

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

function getMessageText(ctx) {
  const message = ctx.msg || {};
  const content = message.message || message;
  const body = message.text
    || content.conversation
    || content.extendedTextMessage?.text
    || content.imageMessage?.caption
    || content.videoMessage?.caption
    || content.documentMessage?.caption
    || (Array.isArray(ctx.args) ? ctx.args.join(' ') : '');
  const prefix = typeof ctx.prefix === 'string' ? ctx.prefix : '';
  return normalizeText(prefix && body.startsWith(prefix) ? body.slice(prefix.length) : body);
}

async function downloadImage(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(12_000) });
  if (!response.ok || !response.body || !response.url.startsWith('https://')) return null;

  const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!['image/gif', 'image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(type)) return null;

  const declaredLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_DOWNLOAD_BYTES) return null;

  const chunks = [];
  let total = 0;
  for await (const chunk of response.body) {
    total += chunk.length;
    if (total > MAX_DOWNLOAD_BYTES) {
      await response.body.cancel().catch(() => {});
      return null;
    }
    chunks.push(chunk);
  }
  return total ? Buffer.concat(chunks, total) : null;
}

async function makeWebpSticker(input) {
  const output = await sharp(input, { animated: true, limitInputPixels: 40_000_000 })
    .resize({ width: 512, height: 512, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80, effort: 4 })
    .toBuffer();
  return output.length <= MAX_STICKER_BYTES ? output : null;
}

function isCoolingDown(chat) {
  const now = Date.now();
  for (const [key, sentAt] of cooldownByChat) {
    if (now - sentAt >= COOLDOWN_MS) cooldownByChat.delete(key);
  }
  if (cooldownByChat.has(chat) && now - cooldownByChat.get(chat) < COOLDOWN_MS) return true;
  if (cooldownByChat.size >= MAX_TRACKED_CHATS) {
    const oldestChat = cooldownByChat.keys().next().value;
    if (oldestChat !== undefined) cooldownByChat.delete(oldestChat);
  }
  cooldownByChat.set(chat, now);
  return false;
}

async function run(ctx) {
  const { socket, from, msg } = ctx;
  if (!socket || typeof socket.sendMessage !== 'function' || !from || !msg) return;

  const text = getMessageText(ctx);
  const trigger = triggers.find((item) => item.pattern.test(text));
  if (!trigger || isCoolingDown(from)) return;

  try {
    const url = trigger.media[Math.floor(Math.random() * trigger.media.length)];
    const image = await downloadImage(url);
    if (!image) return;
    const sticker = await makeWebpSticker(image);
    if (!sticker) return;
    await socket.sendMessage(from, { sticker }, { quoted: msg });
  } catch {
    // Ignore transient download, decoding, or send failures; do not send raw links.
  }
}

module.exports = { commands, run };
