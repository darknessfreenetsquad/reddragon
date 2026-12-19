'use strict';

const { downloadMediaMessage } = require('@whiskeysockets/baileys');
const { redDragon } = require('../lib/response-style');

function normalizeJid(jid) {
  return String(jid || '').split(':')[0].split('@')[0];
}

function unwrapMessage(message) {
  let current = message;
  for (let i = 0; i < 8 && current; i++) {
    if (current.groupStatusMessageV2?.message) current = current.groupStatusMessageV2.message;
    else if (current.ephemeralMessage?.message) current = current.ephemeralMessage.message;
    else if (current.viewOnceMessage?.message) current = current.viewOnceMessage.message;
    else if (current.viewOnceMessageV2?.message) current = current.viewOnceMessageV2.message;
    else if (current.viewOnceMessageV2Extension?.message) current = current.viewOnceMessageV2Extension.message;
    else if (current.documentWithCaptionMessage?.message) current = current.documentWithCaptionMessage.message;
    else if (current.message) current = current.message;
    else break;
  }
  return current;
}

module.exports = {
  commands: ['save', 'savefile', 'download'],
  async run(ctx) {
    const { socket, from, msg, args, sender, quoted } = ctx;
    const ownerList = Array.isArray(global.owners) ? global.owners : [];
    const ownerJids = ownerList.map(normalizeJid);
    const senderId = normalizeJid(sender || msg.key?.participant || msg.key?.remoteJid);
    const botId = normalizeJid(socket.user?.id);
    const isOwner = ownerJids.includes(senderId) || (botId && senderId === botId);

    if (!isOwner) {
      return socket.sendMessage(from, {
        text: redDragon('SAVE MEDIA', ['❌ Owner-only command.'])
      }, { quoted: msg });
    }

    const quotedMessage = quoted?.message || quoted?.msg || quoted;
    if (!quotedMessage) {
      return socket.sendMessage(from, {
        text: redDragon('SAVE MEDIA', ['Reply to an image, video, audio, document, or sticker with .save'])
      }, { quoted: msg });
    }

    try {
      const content = unwrapMessage(quotedMessage);
      const mediaTypes = ['imageMessage', 'videoMessage', 'audioMessage', 'documentMessage', 'stickerMessage'];
      const mediaType = mediaTypes.find(type => content?.[type]);

      if (!mediaType) {
        return socket.sendMessage(from, {
          text: redDragon('SAVE MEDIA', ['❌ The replied message contains no supported media.'])
        }, { quoted: msg });
      }

      const mediaMessage = { message: content };
      const buffer = await downloadMediaMessage(mediaMessage, 'buffer', {}, { logger: console });
      if (!Buffer.isBuffer(buffer) || !buffer.length) throw new Error('Downloaded media is empty.');

      const mediaData = content[mediaType];
      const mimetype = mediaData.mimetype || 'application/octet-stream';
      const destination = senderId === botId ? (socket.user?.id || sender) : (sender || from);

      let payload;
      if (mediaType === 'imageMessage') payload = { image: buffer, mimetype };
      else if (mediaType === 'videoMessage') payload = { video: buffer, mimetype };
      else if (mediaType === 'audioMessage') payload = { audio: buffer, mimetype, ptt: Boolean(mediaData.ptt) };
      else if (mediaType === 'documentMessage') payload = { document: buffer, mimetype, fileName: mediaData.fileName || 'document' };
      else payload = { sticker: buffer };

      await socket.sendMessage(destination, payload);
      await socket.sendMessage(from, {
        text: redDragon('SAVE MEDIA', ['✅ Media recovered and sent to your chat.'])
      }, { quoted: msg });
    } catch (error) {
      console.error('SAVE plugin error:', error);
      await socket.sendMessage(from, {
        text: redDragon('SAVE ERROR', [error.message || 'Could not recover media.'])
      }, { quoted: msg });
    }
  }
};
