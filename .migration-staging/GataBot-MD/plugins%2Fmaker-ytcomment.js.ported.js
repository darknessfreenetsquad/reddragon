'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

const API_URL = 'https://some-random-api.com/canvas/youtube-comment';
const FALLBACK_AVATAR = 'https://telegra.ph/file/24fa902ead26340f3df2c.png';
const REQUEST_TIMEOUT_MS = 20000;
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_COMMENT_LENGTH = 500;

function getSender(ctx) {
  const { msg, from } = ctx;
  return msg?.key?.participant || msg?.key?.remoteJid || from;
}

function getDisplayName(ctx, sender) {
  const participant = ctx.groupMetadata?.participants?.find(item => item.id === sender);
  const name = ctx.msg?.pushName || participant?.notify || participant?.name;
  if (name) return String(name).slice(0, 80);
  return String(sender || 'WhatsApp user').split('@')[0].slice(0, 80);
}

async function getAvatarUrl(socket, sender) {
  if (typeof socket.profilePictureUrl === 'function' && sender) {
    try {
      const url = await socket.profilePictureUrl(sender, 'image');
      if (typeof url === 'string' && /^https:\/\//i.test(url)) return url;
    } catch (_) {
      // A missing or private profile photo uses the same neutral fallback as the source plugin.
    }
  }
  return FALLBACK_AVATAR;
}

module.exports = {
  commands: ['ytcomment'],
  async run(ctx) {
    const { socket, from, msg, args = [], footer, prefix = '.' } = ctx;
    const comment = args.join(' ').trim();

    if (!comment) {
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE COMMENT MEME', [`Usage: ${prefix}ytcomment <comment>`], footer)
      }, { quoted: msg });
      return;
    }

    if (comment.length > MAX_COMMENT_LENGTH) {
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE COMMENT MEME', [`Keep the comment under ${MAX_COMMENT_LENGTH} characters.`], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const sender = getSender(ctx);
      const avatar = await getAvatarUrl(socket, sender);
      const response = await axios.get(API_URL, {
        params: { avatar, comment, username: getDisplayName(ctx, sender) },
        responseType: 'arraybuffer',
        timeout: REQUEST_TIMEOUT_MS,
        maxContentLength: MAX_IMAGE_BYTES,
        maxBodyLength: MAX_IMAGE_BYTES,
        validateStatus: () => true,
        headers: { Accept: 'image/*', 'User-Agent': 'RedDragon-WhatsApp-Bot/1.0' }
      });

      const contentType = String(response.headers?.['content-type'] || '')
        .split(';')[0]
        .trim()
        .toLowerCase();
      const image = Buffer.from(response.data || []);

      if (response.status >= 400 || !contentType.startsWith('image/') || !image.length) {
        throw new Error(`The image service returned an unsupported response (HTTP ${response.status}).`);
      }

      await socket.sendMessage(from, {
        image,
        caption: redDragon('YOUTUBE COMMENT MEME', ['Your YouTube comment image is ready.'], footer)
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE COMMENT ERROR', [error.message || 'The image could not be created right now.'], footer)
      }, { quoted: msg });
    }
  }
};
