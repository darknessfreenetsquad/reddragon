'use strict';

const axios = require('axios');
const config = require('../../config');
const { sticker } = require('../../lib/sticker');
const { redDragon } = require('../../lib/response-style');

const COMMANDS = ['attp', 'ttp', 'ttp2', 'ttp3', 'ttp4', 'attp2'];
const MAX_TEXT_LENGTH = 500;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 25_000;

function getMessageText(msg) {
  let content = msg?.message || {};
  content = content.ephemeralMessage?.message ||
    content.viewOnceMessage?.message ||
    content.viewOnceMessageV2?.message ||
    content;

  return String(
    msg?.text ||
    content.conversation ||
    content.extendedTextMessage?.text ||
    content.imageMessage?.caption ||
    content.videoMessage?.caption ||
    content.documentMessage?.caption ||
    ''
  ).trim();
}

function getInvocation(ctx, messageText) {
  const allowed = new Set(COMMANDS);
  const explicit = String(ctx.command || '').replace(/^\./, '').toLowerCase();
  if (allowed.has(explicit)) return explicit;

  const escapedPrefix = String(ctx.prefix || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = messageText.match(new RegExp(`^(?:${escapedPrefix})?([^\\s]+)`));
  const inferred = String(match?.[1] || '').toLowerCase();
  return allowed.has(inferred) ? inferred : '';
}

function getTextArgument(ctx, messageText, command) {
  if (Array.isArray(ctx.args) && ctx.args.length) return ctx.args.join(' ').trim();

  const prefix = String(ctx.prefix || '');
  const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const commandPattern = new RegExp(`^(?:${escapedPrefix})?${command}\\b`, 'i');
  return messageText.replace(commandPattern, '').trim();
}

function buildApiUrl(method, text, apiKey) {
  const base = String(config.APIs?.fgmods || 'https://api-fgmods.ddns.net').replace(/\/+$/, '');
  const apiBase = new URL(base);
  if (apiBase.protocol !== 'https:' || apiBase.username || apiBase.password) {
    throw new Error('The configured text-sticker API must use a credential-free HTTPS base URL.');
  }

  const endpoint = new URL(`${apiBase.href}/maker/${method}`);
  endpoint.searchParams.set('text', text);
  endpoint.searchParams.set('apikey', apiKey);
  return endpoint;
}

async function requestStickerImage(method, text, apiKey) {
  const endpoint = buildApiUrl(method, text, apiKey);
  const response = await axios.get(endpoint.href, {
    responseType: 'arraybuffer',
    timeout: REQUEST_TIMEOUT_MS,
    maxContentLength: MAX_IMAGE_BYTES,
    maxBodyLength: MAX_IMAGE_BYTES,
    maxRedirects: 0,
    headers: { Accept: 'image/webp,image/png,image/jpeg,image/gif,image/*' }
  });

  const contentType = String(response.headers?.['content-type'] || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  const image = Buffer.from(response.data || []);
  if (!contentType.startsWith('image/') || !image.length || image.length > MAX_IMAGE_BYTES) {
    throw new Error('The configured text-sticker service did not return a supported image.');
  }
  return image;
}

module.exports = {
  commands: COMMANDS,

  async run(ctx) {
    const { socket, from, msg, args = [], prefix = '', footer = '' } = ctx;
    const messageText = getMessageText(msg);
    const command = getInvocation(ctx, messageText);
    const text = getTextArgument({ ...ctx, args, prefix }, messageText, command);

    if (!command || !text) {
      await socket.sendMessage(from, {
        text: redDragon('TEXT-TO-STICKER', [
          `Write the text that should appear on the sticker. Example: ${prefix || '.'}attp New sticker`,
          `The ${prefix || '.'}attp command makes an animated text sticker; ${prefix || '.'}ttp makes a static text sticker.`
        ], footer)
      }, { quoted: msg });
      return;
    }

    if (text.length > MAX_TEXT_LENGTH) {
      await socket.sendMessage(from, {
        text: redDragon('TEXT TOO LONG', [`Keep sticker text to ${MAX_TEXT_LENGTH} characters or fewer.`], footer)
      }, { quoted: msg });
      return;
    }

    const apiKey = String(config.APIKeys?.fgmods || '').trim();
    if (!apiKey) {
      await socket.sendMessage(from, {
        text: redDragon('STICKER SERVICE NOT CONFIGURED', [
          'Set the FGMODS_API_KEY environment variable before using this command.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const method = command.startsWith('attp') ? 'attp' : 'ttp';
      const image = await requestStickerImage(method, text, apiKey);
      const stickerBuffer = await sticker(
        image,
        null,
        config.BOT_NAME || 'Red Mini',
        config.OWNER_NAME || 'Red Dragon'
      );
      await socket.sendMessage(from, { sticker: stickerBuffer }, { quoted: msg });
    } catch {
      await socket.sendMessage(from, {
        text: redDragon('STICKER GENERATION FAILED', [
          'The text-sticker service is unavailable or returned an unsupported image. Please try again later.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
