'use strict';

const axios = require('axios');
let responseStyle;
try {
  responseStyle = require('../lib/response-style');
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
  responseStyle = require('../../lib/response-style');
}
const { redDragon } = responseStyle;

const API_BASE = 'https://some-random-api.com/canvas/lolice';
const FALLBACK_AVATAR = 'https://telegra.ph/file/24fa902ead26340f3df2c.png';
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

function getContextInfo(message) {
  let content = message?.message || {};
  for (let depth = 0; depth < 3; depth += 1) {
    const wrapper = content.ephemeralMessage || content.viewOnceMessage || content.viewOnceMessageV2;
    if (!wrapper?.message) break;
    content = wrapper.message;
  }

  for (const part of Object.values(content)) {
    if (part?.contextInfo) return part.contextInfo;
  }
  return {};
}

function getTargetJid(ctx) {
  const msg = ctx.msg || {};
  const contextInfo = getContextInfo(msg);
  const quotedJid = contextInfo.participant;
  const mentionedJid = contextInfo.mentionedJid?.[0];
  const senderJid = msg.key?.participant || msg.key?.remoteJid;

  return quotedJid || mentionedJid || (msg.key?.fromMe ? ctx.socket.user?.id : senderJid);
}

async function getAvatarUrl(socket, jid) {
  if (typeof socket.profilePictureUrl !== 'function') return FALLBACK_AVATAR;
  try {
    return await socket.profilePictureUrl(jid, 'image');
  } catch {
    return FALLBACK_AVATAR;
  }
}

async function fetchLoliceImage(avatarUrl) {
  const endpoint = new URL(API_BASE);
  endpoint.searchParams.set('avatar', avatarUrl);

  const response = await axios.get(endpoint.toString(), {
    responseType: 'arraybuffer',
    timeout: 30000,
    maxContentLength: MAX_IMAGE_BYTES,
    maxBodyLength: MAX_IMAGE_BYTES,
    headers: { Accept: 'image/*', 'User-Agent': 'Mozilla/5.0' }
  });
  const mime = String(response.headers?.['content-type'] || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  const image = Buffer.from(response.data || []);

  if (!mime.startsWith('image/') || !image.length) {
    throw new Error('The image service did not return a valid image.');
  }
  if (image.length > MAX_IMAGE_BYTES) {
    throw new Error('The generated image exceeds the 12 MB limit.');
  }
  return image;
}

module.exports = {
  commands: ['lolice'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    try {
      const targetJid = getTargetJid(ctx);
      if (!targetJid) throw new Error('Could not determine whose profile photo to use.');

      const avatarUrl = await getAvatarUrl(socket, targetJid);
      const image = await fetchLoliceImage(avatarUrl);
      await socket.sendMessage(from, {
        image,
        caption: redDragon('CALL THE POLICE!', ['The lolice meme is ready. 😱'], footer)
      }, { quoted: msg });
    } catch (error) {
      console.warn('[LOLICE] Meme generation failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('LOLICE IMAGE FAILED', [error.message || 'The image could not be generated.'], footer)
      }, { quoted: msg });
    }
  }
};
