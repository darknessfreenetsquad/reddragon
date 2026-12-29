'use strict';

const axios = require('axios');
const { sticker } = require('../lib/sticker');
const { redDragon } = require('../lib/response-style');

const QUOTE_API = 'https://bot.lyo.su/quote/generate';
const FALLBACK_AVATAR = 'https://telegra.ph/file/a2ae6cbfa40f6eeea0cf1.jpg';
const MAX_TEXT_LENGTH = 30;
const REQUEST_TIMEOUT = 25000;
const MAX_RESPONSE_BYTES = 8 * 1024 * 1024;

function quotedText(msg) {
  if (typeof msg?.quoted?.text === 'string') return msg.quoted.text;

  const message = msg?.message;
  const contextInfo = message?.extendedTextMessage?.contextInfo
    || message?.imageMessage?.contextInfo
    || message?.videoMessage?.contextInfo
    || message?.documentMessage?.contextInfo;
  const quoted = contextInfo?.quotedMessage;
  if (!quoted) return '';

  return quoted.conversation
    || quoted.extendedTextMessage?.text
    || quoted.imageMessage?.caption
    || quoted.videoMessage?.caption
    || quoted.documentMessage?.caption
    || '';
}

function responseText(title, lines, footer) {
  return redDragon(title, lines, footer || '');
}

module.exports = {
  commands: ['qc'],

  async run(ctx) {
    const { socket, from, msg, args = [], prefix = '.', footer = '' } = ctx;
    const text = args.length ? args.join(' ').trim() : quotedText(msg).trim();

    if (!text) {
      return socket.sendMessage(from, {
        text: responseText('Text required', [
          `Add text or reply to a text message. Example: ${prefix}qc Hello, world!`
        ], footer)
      }, { quoted: msg });
    }

    if (text.length > MAX_TEXT_LENGTH) {
      return socket.sendMessage(from, {
        text: responseText('Text is too long', [
          `Keep the quote to ${MAX_TEXT_LENGTH} characters or fewer.`
        ], footer)
      }, { quoted: msg });
    }

    try {
      const sender = msg?.key?.participant
        || msg?.key?.remoteJid
        || msg?.participant
        || from;
      const avatarUrl = await socket.profilePictureUrl(sender, 'image').catch(() => FALLBACK_AVATAR);
      const displayName = msg?.pushName || msg?.senderName || 'WhatsApp user';
      const payload = {
        type: 'quote',
        format: 'png',
        backgroundColor: '#000000',
        width: 512,
        height: 768,
        scale: 2,
        messages: [{
          entities: [],
          avatar: true,
          from: {
            id: 1,
            name: displayName,
            photo: { url: avatarUrl }
          },
          text,
          replyMessage: {}
        }]
      };

      const response = await axios.post(QUOTE_API, payload, {
        headers: { 'Content-Type': 'application/json' },
        timeout: REQUEST_TIMEOUT,
        maxContentLength: MAX_RESPONSE_BYTES,
        maxBodyLength: MAX_RESPONSE_BYTES
      });
      const encodedImage = response?.data?.result?.image;
      if (typeof encodedImage !== 'string' || !encodedImage) {
        throw new Error('The quote service returned no image.');
      }

      const pngBuffer = Buffer.from(encodedImage, 'base64');
      if (!pngBuffer.length) throw new Error('The quote service returned an empty image.');

      const webpSticker = await sticker(
        pngBuffer,
        false,
        ctx.config?.packname || 'RED DRAGON DFS',
        ctx.config?.author || 'RED DRAGON DFS'
      );
      return socket.sendMessage(from, { sticker: webpSticker }, { quoted: msg });
    } catch (error) {
      console.error('[qc] Quote sticker generation failed:', error?.message || error);
      return socket.sendMessage(from, {
        text: responseText('Sticker generation failed', [
          'The quote image could not be created right now. Please try again later.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
