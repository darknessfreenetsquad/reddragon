'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

const SIMPCARD_API = 'https://some-random-api.com/canvas/simpcard';
const DEFAULT_AVATAR = 'https://telegra.ph/file/24fa902ead26340f3df2c.png';
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 25000;

function getContextInfo(msg) {
  return msg?.message?.extendedTextMessage?.contextInfo ||
    msg?.message?.imageMessage?.contextInfo ||
    msg?.message?.videoMessage?.contextInfo ||
    msg?.message?.documentMessage?.contextInfo || {};
}

function getTargetJid(msg, socket) {
  const context = getContextInfo(msg);
  const quotedJid = context.participant || context.remoteJid;
  const mentionedJid = context.mentionedJid?.[0];
  const senderJid = msg?.key?.participant || msg?.key?.remoteJid;

  if (quotedJid) return quotedJid;
  if (mentionedJid) return mentionedJid;
  if (msg?.key?.fromMe && socket?.user?.id) return socket.user.id;
  return senderJid;
}

module.exports = {
  commands: ['simpcard'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    const targetJid = getTargetJid(msg, socket);

    if (!targetJid) {
      await socket.sendMessage(from, {
        text: redDragon('SIMP CARD', ['I could not determine whose profile photo to use.'], footer)
      }, { quoted: msg });
      return;
    }

    try {
      let avatarUrl = DEFAULT_AVATAR;
      if (typeof socket.profilePictureUrl === 'function') {
        avatarUrl = await socket.profilePictureUrl(targetJid, 'image').catch(() => DEFAULT_AVATAR);
      }

      // The source service needs the chosen profile-photo URL to render the card.
      const response = await axios.get(SIMPCARD_API, {
        params: { avatar: avatarUrl },
        responseType: 'arraybuffer',
        timeout: REQUEST_TIMEOUT_MS,
        maxContentLength: MAX_IMAGE_BYTES,
        maxBodyLength: MAX_IMAGE_BYTES,
        headers: { Accept: 'image/*' },
        validateStatus: status => status >= 200 && status < 300
      });

      const image = Buffer.from(response.data || []);
      const mime = String(response.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (!image.length || image.length > MAX_IMAGE_BYTES || !mime.startsWith('image/')) {
        throw new Error('The image service returned an invalid or oversized image.');
      }

      await socket.sendMessage(from, {
        image,
        mimetype: mime,
        caption: redDragon('SIMP CARD', ["WTF, you're a simp? 😆"], footer)
      }, { quoted: msg });
    } catch (error) {
      console.warn('[SIMP CARD] Image generation failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('SIMP CARD FAILED', [error.message || 'The image service is unavailable.'], footer)
      }, { quoted: msg });
    }
  }
};
