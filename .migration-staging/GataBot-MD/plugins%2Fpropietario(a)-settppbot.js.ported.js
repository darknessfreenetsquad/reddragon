'use strict';

const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const { redDragon } = require('../../lib/response-style');

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

function getQuotedMessage(msg) {
  const context = msg?.message?.extendedTextMessage?.contextInfo ||
    msg?.message?.imageMessage?.contextInfo || {};
  return context.quotedMessage || null;
}

function findImageMessage(msg) {
  for (const source of [msg?.message, getQuotedMessage(msg)]) {
    if (source?.imageMessage) return source.imageMessage;
  }
  return null;
}

async function downloadImage(imageMessage) {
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
  // The target already has `fullpp` for this feature family, so use distinct aliases.
  commands: ['setppbot2', 'cambiafoto2', 'fotobot2'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;

    if (!ctx.isOwner) {
      await socket.sendMessage(from, {
        text: redDragon('BOT PROFILE PHOTO', ['Only the bot owner can change the bot profile picture.'], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const imageMessage = findImageMessage(msg);
      if (!imageMessage) {
        throw new Error('Reply to an image or send an image with the command.');
      }

      const image = await downloadImage(imageMessage);
      const botId = socket.user?.id;
      if (!botId) throw new Error('Could not determine the bot account.');

      await socket.updateProfilePicture(botId, { url: image });
      await socket.sendMessage(from, {
        text: redDragon('BOT PROFILE UPDATED', ['The bot profile picture has been changed.'], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[SET-PP-BOT] Profile picture update failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('PROFILE PHOTO ERROR', [error.message || 'WhatsApp could not update the profile picture.'], footer)
      }, { quoted: msg });
    }
  }
};
