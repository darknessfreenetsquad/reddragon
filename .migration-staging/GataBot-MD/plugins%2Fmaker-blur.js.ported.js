'use strict';

const axios = require('axios');

let redDragon;
try {
  ({ redDragon } = require('../lib/response-style'));
} catch {
  ({ redDragon } = require('../../lib/response-style'));
}

const BLUR_API = 'https://some-random-api.com/canvas/blur';
const FALLBACK_AVATAR = 'https://telegra.ph/file/24fa902ead26340f3df2c.png';
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

function getContextInfo(msg) {
  const content = msg?.message || {};
  for (const value of Object.values(content)) {
    if (value?.contextInfo) return value.contextInfo;
  }
  return msg?.contextInfo || null;
}

function isImage(buffer) {
  if (!buffer || buffer.length < 12) return false;
  const png = buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const jpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const webp = buffer.subarray(0, 4).toString('ascii') === 'RIFF'
    && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  return png || jpeg || webp;
}

function normalizeJid(value) {
  return typeof value === 'string' && value.includes('@') && !value.endsWith('@g.us')
    ? value.trim()
    : null;
}

module.exports = {
  commands: ['blur', 'difuminar2'],

  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    const contextInfo = getContextInfo(msg);
    const quotedSender = normalizeJid(msg?.quoted?.sender || contextInfo?.participant);
    const mentionedSender = normalizeJid(
      msg?.mentionedJid?.[0] || contextInfo?.mentionedJid?.[0]
    );
    const sender = normalizeJid(
      msg?.key?.participant || msg?.participant || msg?.sender || msg?.key?.remoteJid || from
    );
    const botJid = normalizeJid(socket?.user?.id || socket?.user?.jid);
    const sentByBot = Boolean(msg?.key?.fromMe || msg?.fromMe);
    const target = quotedSender || mentionedSender || (sentByBot ? botJid : sender);

    if (!target) {
      await socket.sendMessage(from, {
        text: redDragon('BLUR EFFECT', ['I could not determine which profile picture to use.'], footer)
      }, { quoted: msg });
      return;
    }

    try {
      let avatarUrl = FALLBACK_AVATAR;
      if (typeof socket.profilePictureUrl === 'function') {
        try {
          avatarUrl = await socket.profilePictureUrl(target, 'image') || FALLBACK_AVATAR;
        } catch {
          // Use the source plugin's fallback avatar when the user has no accessible profile photo.
        }
      }

      const response = await axios.get(BLUR_API, {
        params: { avatar: avatarUrl },
        responseType: 'arraybuffer',
        timeout: 20000,
        maxContentLength: MAX_IMAGE_BYTES,
        maxBodyLength: MAX_IMAGE_BYTES,
        validateStatus: status => status >= 200 && status < 300
      });

      const image = Buffer.from(response.data || []);
      if (!image.length || image.length > MAX_IMAGE_BYTES || !isImage(image)) {
        throw new Error('The blur service did not return a valid image.');
      }

      await socket.sendMessage(from, {
        image,
        caption: redDragon('BLURRED PROFILE PICTURE', ['Here is the blurred avatar.'], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[BLUR] Image generation failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('BLUR EFFECT', ['The image could not be generated. Please try again later.'], footer)
      }, { quoted: msg });
    }
  }
};
