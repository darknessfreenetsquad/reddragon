'use strict';

const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const { redDragon } = require('../../lib/response-style');

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

function getQuotedMessage(msg) {
  const message = msg?.message || {};
  for (const content of Object.values(message)) {
    if (content?.contextInfo?.quotedMessage) return content.contextInfo.quotedMessage;
  }
  return null;
}

function findImage(msg) {
  for (const source of [msg?.message, getQuotedMessage(msg)]) {
    if (!source) continue;
    if (source.imageMessage) return source.imageMessage;
    for (const content of Object.values(source)) {
      if (content?.imageMessage) return content.imageMessage;
    }
  }
  return null;
}

async function downloadImage(imageMessage) {
  const mime = String(imageMessage?.mimetype || '').toLowerCase();
  if (!mime.startsWith('image/')) throw new Error('Reply to an image or send an image with the command.');

  const stream = await downloadContentFromMessage(imageMessage, 'image');
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > MAX_IMAGE_BYTES) throw new Error('The image exceeds the 15 MB limit.');
    chunks.push(chunk);
  }

  const image = Buffer.concat(chunks);
  if (!image.length) throw new Error('The image could not be downloaded.');
  return image;
}

module.exports = {
  commands: ['setpp', 'setppgroup', 'setppgrup', 'setppgc'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    const reply = async (title, lines) => socket.sendMessage(from, {
      text: redDragon(title, lines, footer)
    }, { quoted: msg });

    if (!ctx.isGroup) {
      await reply('GROUP PROFILE PHOTO', ['Use this command inside a WhatsApp group.']);
      return;
    }
    if (!ctx.isGroupAdmin) {
      await reply('ADMIN REQUIRED', ['Only a group admin can change the group profile picture.']);
      return;
    }
    if (!ctx.isBotAdmin) {
      await reply('BOT ADMIN REQUIRED', ['The bot must be a group admin to change the group profile picture.']);
      return;
    }

    try {
      const imageMessage = findImage(msg);
      if (!imageMessage) throw new Error('Reply to an image or send an image with the command.');
      const image = await downloadImage(imageMessage);
      await socket.updateProfilePicture(from, { url: image });
      await reply('GROUP PROFILE UPDATED', ['The group profile picture has been changed.']);
    } catch (error) {
      await reply('PROFILE PHOTO ERROR', [error.message || 'WhatsApp could not update the group profile picture.']);
    }
  }
};
