'use strict';

const axios = require('axios');
const { sticker } = require('../../lib/sticker');
const { redDragon } = require('../../lib/response-style');

const API_URL = 'https://nekos.life/api/v2/img/feed';
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

function getContextInfo(message) {
  let content = message?.message || {};
  content = content.ephemeralMessage?.message ||
    content.viewOnceMessage?.message ||
    content.viewOnceMessageV2?.message ||
    content;

  for (const value of Object.values(content)) {
    if (value && typeof value === 'object' && value.contextInfo) return value.contextInfo;
  }
  return {};
}

function displayNumber(jid) {
  return String(jid || '').split('@')[0].split(':')[0];
}

function isAllowedImageUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' &&
      (url.hostname === 'nekos.life' || url.hostname.endsWith('.nekos.life'));
  } catch {
    return false;
  }
}

module.exports = {
  commands: ['alimentar', 'food', 'alimentándose', 'alimentando'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    const contextInfo = getContextInfo(msg);
    const sender = msg?.key?.participant || msg?.key?.remoteJid || from;
    const recipients = [];

    if (contextInfo.participant) recipients.push(contextInfo.participant);
    if (Array.isArray(contextInfo.mentionedJid)) recipients.push(...contextInfo.mentionedJid);
    if (!recipients.length) recipients.push(sender);

    const uniqueRecipients = [...new Set(recipients)];
    const recipientNames = uniqueRecipients.map(jid =>
      jid === sender ? 'someone' : `+${displayNumber(jid)}`
    );
    const stickerLabel = `+${displayNumber(sender)} is feeding ${recipientNames.join(', ')}`;

    try {
      const { data } = await axios.get(API_URL, {
        timeout: 12000,
        maxContentLength: 128 * 1024,
        headers: { Accept: 'application/json' }
      });
      const imageUrl = data?.url;
      if (!isAllowedImageUrl(imageUrl)) throw new Error('The image service returned an unsupported image URL.');

      const response = await axios.get(imageUrl, {
        responseType: 'arraybuffer',
        timeout: 30000,
        maxRedirects: 0,
        maxContentLength: MAX_IMAGE_BYTES,
        maxBodyLength: MAX_IMAGE_BYTES,
        headers: { Accept: 'image/*' }
      });
      const mimeType = String(response.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (!mimeType.startsWith('image/')) throw new Error('The image service did not return an image.');

      const image = Buffer.from(response.data || []);
      if (!image.length || image.length > MAX_IMAGE_BYTES) {
        throw new Error('The returned image is empty or exceeds the 20 MB limit.');
      }

      const stickerBuffer = await sticker(image, null, stickerLabel);
      await socket.sendMessage(from, { sticker: stickerBuffer }, { quoted: msg });
    } catch (error) {
      console.error('[FEED STICKER] Failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('FEED STICKER FAILED', [
          error.message || 'The image or sticker service is unavailable.',
          'Please try again later.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
