'use strict';

const axios = require('axios');
const { sticker } = require('../../lib/sticker');
const settings = require('../../settings');
const { redDragon } = require('../../lib/response-style');

const MAX_STICKERS_PER_COMMAND = 10;
const MEDIA_DELAY_MS = 3000;
const MAX_MEDIA_BYTES = 8 * 1024 * 1024;
const PACK_NAME_PATTERN = /^[A-Za-z0-9_]{1,64}$/;
const BOT_TOKEN_PATTERN = /^\d+:[A-Za-z0-9_-]{20,}$/;

function wait(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

function parseStickerPackName(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  if (
    url.protocol !== 'https:' ||
    url.hostname.toLowerCase() !== 't.me' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) return null;

  const match = url.pathname.match(/^\/addstickers\/([A-Za-z0-9_]{1,64})\/?$/);
  return match && PACK_NAME_PATTERN.test(match[1]) ? match[1] : null;
}

async function telegramApi(token, method, params = {}) {
  const response = await axios.get(`https://api.telegram.org/bot${token}/${method}`, {
    params,
    timeout: 15000,
    maxContentLength: MAX_MEDIA_BYTES,
    maxBodyLength: MAX_MEDIA_BYTES,
    headers: { Accept: 'application/json' }
  });

  if (!response.data?.ok || !response.data.result) {
    throw new Error('Telegram returned an unsuccessful API response.');
  }
  return response.data.result;
}

function selectStaticImageFileId(item) {
  if (!item || typeof item !== 'object') return null;
  const thumbnailId = item.thumbnail?.file_id || item.thumb?.file_id;
  if (thumbnailId) return thumbnailId;
  if (!item.is_animated && !item.is_video && item.file_id) return item.file_id;
  return null;
}

function safeTelegramFilePath(value) {
  if (typeof value !== 'string' || !value || value.startsWith('/')) return null;
  const parts = value.split('/');
  if (parts.some(part => !part || part === '.' || part === '..' || !/^[A-Za-z0-9_.-]+$/.test(part))) return null;
  return parts.map(encodeURIComponent).join('/');
}

module.exports = {
  commands: ['stickertele', 'stickertelegram', 'stikertele', 'stikertelegram'],
  async run(ctx) {
    const { socket, from, msg, args, prefix, footer } = ctx;
    const link = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
    const packName = parseStickerPackName(link);
    const token = process.env.TELEGRAM_BOT_TOKEN || '';

    if (!packName) {
      await socket.sendMessage(from, {
        text: redDragon('TELEGRAM STICKERS', [
          `Usage: ${prefix}stickertelegram https://t.me/addstickers/<pack-name>`,
          'Provide a valid public Telegram sticker-pack link.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    if (!BOT_TOKEN_PATTERN.test(token)) {
      await socket.sendMessage(from, {
        text: redDragon('TELEGRAM STICKERS', [
          'Telegram sticker retrieval is not configured.',
          'Set TELEGRAM_BOT_TOKEN in the bot environment; never put a bot token in this plugin or a public repository.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const pack = await telegramApi(token, 'getStickerSet', { name: packName });
      const stickers = Array.isArray(pack.stickers) ? pack.stickers : [];
      const selected = stickers
        .map(item => ({ item, fileId: selectStaticImageFileId(item) }))
        .filter(entry => entry.fileId)
        .slice(0, MAX_STICKERS_PER_COMMAND);

      if (!selected.length) {
        await socket.sendMessage(from, {
          text: redDragon('TELEGRAM STICKERS', ['This pack has no compatible static sticker images to send.'], footer)
        }, { quoted: msg });
        return;
      }

      await socket.sendMessage(from, {
        text: redDragon('TELEGRAM STICKERS', [
          `Found ${stickers.length} stickers. Sending ${selected.length} compatible image${selected.length === 1 ? '' : 's'} (maximum ${MAX_STICKERS_PER_COMMAND} per command).`
        ], footer)
      }, { quoted: msg });

      for (let index = 0; index < selected.length; index += 1) {
        const { fileId } = selected[index];
        const file = await telegramApi(token, 'getFile', { file_id: fileId });
        const relativePath = safeTelegramFilePath(file.file_path);
        if (!relativePath) throw new Error('Telegram returned an invalid file path.');

        const media = await axios.get(
          `https://api.telegram.org/file/bot${token}/${relativePath}`,
          {
            responseType: 'arraybuffer',
            timeout: 20000,
            maxContentLength: MAX_MEDIA_BYTES,
            maxBodyLength: MAX_MEDIA_BYTES,
            headers: { Accept: 'image/webp,image/*' }
          }
        );
        const image = await sticker(Buffer.from(media.data), null, settings.packname, settings.author);
        await socket.sendMessage(from, { sticker: image }, { quoted: msg });

        if (index < selected.length - 1) await wait(MEDIA_DELAY_MS);
      }
    } catch (error) {
      console.error('[STICKERTELEGRAM] Retrieval failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('TELEGRAM STICKERS', [
          'Unable to retrieve this sticker pack right now. Check the link and Telegram bot configuration, then try again.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
