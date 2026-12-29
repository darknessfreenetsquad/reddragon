'use strict';

const axios = require('axios');
const { redDragon } = require('../../lib/response-style');

const CARD_API = 'https://some-random-api.com/canvas/horny';
const FALLBACK_AVATAR = 'https://telegra.ph/file/24fa902ead26340f3df2c.png';
const MAX_CARD_BYTES = 10 * 1024 * 1024;

function getContextInfo(msg) {
  const message = msg?.message || {};
  return message.extendedTextMessage?.contextInfo ||
    message.imageMessage?.contextInfo ||
    message.videoMessage?.contextInfo ||
    message.documentMessage?.contextInfo ||
    message.stickerMessage?.contextInfo || {};
}

function getTargetJid(ctx) {
  const { socket, msg } = ctx;
  const contextInfo = getContextInfo(msg);
  const quotedSender = contextInfo.participant;
  const mentionedSender = contextInfo.mentionedJid?.[0];
  const sender = msg?.key?.participant || msg?.key?.remoteJid;

  return quotedSender || mentionedSender ||
    (msg?.key?.fromMe ? socket.user?.id : sender) || sender;
}

module.exports = {
  commands: ['hornycard', 'hornylicense'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    try {
      const target = getTargetJid(ctx);
      if (!target) throw new Error('Could not determine whose card to create.');

      let avatar = FALLBACK_AVATAR;
      try {
        avatar = await socket.profilePictureUrl(target, 'image') || FALLBACK_AVATAR;
      } catch {
        // Use the source plugin's fallback avatar when no profile photo is available.
      }

      const response = await axios.get(CARD_API, {
        params: { avatar },
        responseType: 'arraybuffer',
        timeout: 30000,
        maxContentLength: MAX_CARD_BYTES,
        maxBodyLength: MAX_CARD_BYTES,
        headers: { Accept: 'image/*', 'User-Agent': 'RedDragon WhatsApp Bot' }
      });
      const mime = String(response.headers?.['content-type'] || '')
        .split(';')[0].trim().toLowerCase();
      const image = Buffer.from(response.data || []);
      if (!mime.startsWith('image/') || !image.length || image.length > MAX_CARD_BYTES) {
        throw new Error('The card service returned an invalid or oversized image.');
      }

      await socket.sendMessage(from, {
        image,
        mimetype: mime,
        fileName: 'hornycard.png',
        caption: redDragon('HORNY CARD', ['You are horny 🥵🔥'], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[HORNYCARD] Card generation failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('HORNY CARD ERROR', [error.message || 'The card service is unavailable.'], footer)
      }, { quoted: msg });
    }
  }
};
