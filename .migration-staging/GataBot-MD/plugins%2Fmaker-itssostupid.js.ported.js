'use strict';

const axios = require('axios');
const { redDragon } = require('../../lib/response-style');

const API_URL = 'https://some-random-api.com/canvas/its-so-stupid';
const FALLBACK_AVATAR = 'https://telegra.ph/file/24fa902ead26340f3df2c.png';
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

function getContextInfo(msg) {
  const message = msg?.message || msg || {};
  return message.extendedTextMessage?.contextInfo ||
    message.imageMessage?.contextInfo ||
    message.videoMessage?.contextInfo ||
    message.documentMessage?.contextInfo ||
    message.buttonsResponseMessage?.contextInfo ||
    {};
}

function getRequestedText(args, prefix = '.') {
  const values = Array.isArray(args)
    ? args.map(value => String(value ?? ''))
    : String(args || '').trim().split(/\s+/).filter(Boolean);

  // Some dispatchers include the command in args; the REDDRAGON context may not.
  if (values.length && new RegExp(`^(?:${escapeRegExp(prefix)}\\s*)?(?:itssostupid|iss|stupid)$`, 'i').test(values[0])) {
    values.shift();
  }

  return values.join(' ').trim().slice(0, 240) || 'im stupid';
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getSenderJid(msg, from) {
  return msg?.key?.participant || msg?.sender || msg?.participant || msg?.key?.remoteJid || from || null;
}

module.exports = {
  commands: ['itssostupid', 'iss', 'stupid'],
  async run(ctx) {
    const { socket, from, msg, args, prefix, footer } = ctx;
    try {
      const contextInfo = getContextInfo(msg);
      const quotedTarget = contextInfo.participant || contextInfo.remoteJid || null;
      const mentionedTarget = Array.isArray(contextInfo.mentionedJid)
        ? contextInfo.mentionedJid[0]
        : null;
      const sender = getSenderJid(msg, from);
      const botJid = socket.user?.id || null;
      const target = quotedTarget || mentionedTarget || (msg?.key?.fromMe ? botJid : sender);

      if (!target) throw new Error('Could not determine whose avatar to use.');

      let avatar;
      try {
        avatar = await socket.profilePictureUrl(target, 'image');
      } catch {
        avatar = FALLBACK_AVATAR;
      }

      const imageResponse = await axios.get(API_URL, {
        params: { avatar, dog: getRequestedText(args, prefix) },
        responseType: 'arraybuffer',
        timeout: 25000,
        maxContentLength: MAX_IMAGE_BYTES,
        maxBodyLength: MAX_IMAGE_BYTES,
        headers: { Accept: 'image/*' }
      });
      const contentType = String(imageResponse.headers?.['content-type'] || '').toLowerCase();
      const image = Buffer.from(imageResponse.data || []);
      if (!contentType.startsWith('image/') || !image.length || image.length > MAX_IMAGE_BYTES) {
        throw new Error('The image service did not return a valid image.');
      }

      await socket.sendMessage(from, {
        image,
        mimetype: contentType.split(';')[0],
        caption: redDragon('IT’S SO STUPID', ['Meme created.'], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[ITSSOSTUPID] Image generation failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('IMAGE GENERATION ERROR', [error.message || 'The meme could not be created.'], footer)
      }, { quoted: msg });
    }
  }
};
