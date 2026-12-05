'use strict';

const axios = require('axios');
const sharp = require('sharp');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const { redDragon } = require('../lib/response-style');
const { requireGroupAdmin } = require('./group');

const MAX_INPUT_BYTES = 15 * 1024 * 1024;
const IMAGE_TYPES = ['imageMessage'];

function getQuotedMessage(msg) {
  const info = msg?.message?.extendedTextMessage?.contextInfo ||
    msg?.message?.imageMessage?.contextInfo ||
    msg?.message?.videoMessage?.contextInfo || {};
  return info.quotedMessage || null;
}

function findImage(msg) {
  for (const source of [msg?.message, getQuotedMessage(msg)]) {
    if (!source) continue;
    for (const type of IMAGE_TYPES) {
      if (source[type]) return source[type];
    }
  }
  return null;
}

async function readImage(ctx) {
  const url = (Array.isArray(ctx.args) ? ctx.args : String(ctx.args || '').split(/\s+/))
    .find(value => /^https?:\/\//i.test(String(value || '')));
  let input;
  if (url) {
    const response = await axios.get(url, {
      responseType: 'arraybuffer',
      timeout: 30000,
      maxContentLength: MAX_INPUT_BYTES,
      maxBodyLength: MAX_INPUT_BYTES,
      headers: { Accept: 'image/*', 'User-Agent': 'Mozilla/5.0' }
    });
    const mime = String(response.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (!mime.startsWith('image/')) throw new Error('That URL did not return an image.');
    input = Buffer.from(response.data);
  } else {
    const image = findImage(ctx.msg);
    if (!image) throw new Error('Reply to an image, send an image with the command, or add a direct image URL.');
    const stream = await downloadContentFromMessage(image, 'image');
    const chunks = [];
    let size = 0;
    for await (const chunk of stream) {
      size += chunk.length;
      if (size > MAX_INPUT_BYTES) throw new Error('Image is larger than the 15 MB limit.');
      chunks.push(chunk);
    }
    input = Buffer.concat(chunks);
  }

  if (!input.length || input.length > MAX_INPUT_BYTES) throw new Error('Image is empty or exceeds the 15 MB limit.');
  return sharp(input, { failOn: 'error' })
    .rotate()
    .resize(640, 640, { fit: 'cover', position: 'centre' })
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();
}

module.exports = {
  commands: ['fullpp', 'fullppgroup', 'groupfullpp'],
  async run(ctx) {
    const { socket, from, msg, command, footer } = ctx;
    try {
      if (command === 'fullpp') {
        if (!ctx.isOwner) {
          await socket.sendMessage(from, { text: redDragon('FULL PROFILE PHOTO', ['Only the bot owner can change the bot profile picture.'], footer) }, { quoted: msg });
          return;
        }
      } else {
        if (!ctx.isGroup) {
          await socket.sendMessage(from, { text: redDragon('GROUP PROFILE PHOTO', ['Use this command inside a WhatsApp group.'], footer) }, { quoted: msg });
          return;
        }
        if (!await requireGroupAdmin(ctx, true)) return;
      }

      const image = await readImage(ctx);
      const target = command === 'fullpp' ? socket.user?.id : from;
      if (!target) throw new Error('Could not determine the WhatsApp profile target.');
      await socket.updateProfilePicture(target, { url: image });
      await socket.sendMessage(from, {
        text: redDragon(command === 'fullpp' ? 'BOT PROFILE UPDATED' : 'GROUP PROFILE UPDATED', [
          command === 'fullpp'
            ? 'The bot profile picture has been changed.'
            : 'The group profile picture has been changed.',
          'Image prepared: 640 × 640'
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[FULLPP] Profile picture update failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('PROFILE PHOTO ERROR', [error.message || 'WhatsApp could not update the profile picture.'], footer)
      }, { quoted: msg });
    }
  }
};
