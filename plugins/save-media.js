'use strict';

const { downloadMediaMessage } = require('@whiskeysockets/baileys');
const { redDragon } = require('../lib/response-style');

function unwrapMessage(message) {
  let current = message;
  for (let i = 0; i < 8 && current; i += 1) {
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
  commands: ['save', 'savefile'],
  async run(ctx) {
    const { socket, from, msg, sender, quoted, footer } = ctx;
    const quotedMessage = quoted?.message || quoted?.msg || quoted;
    if (!quotedMessage) {
      await socket.sendMessage(from, {
        text: redDragon('SAVE MEDIA', ['Reply to an image, video, audio, document, or sticker with .save.'], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const content = unwrapMessage(quotedMessage);
      const mediaTypes = ['imageMessage', 'videoMessage', 'audioMessage', 'documentMessage', 'stickerMessage'];
      const mediaType = mediaTypes.find(type => content?.[type]);
      if (!mediaType) throw new Error('The replied message has no supported media.');

      const buffer = await downloadMediaMessage(
        { message: content },
        'buffer',
        {},
        { logger: console }
      );
      if (!Buffer.isBuffer(buffer) || !buffer.length) throw new Error('Downloaded media is empty.');

      const mediaData = content[mediaType] || {};
      const mimetype = mediaData.mimetype || 'application/octet-stream';
      let payload;
      if (mediaType === 'imageMessage') payload = { image: buffer, mimetype, caption: mediaData.caption || undefined };
      else if (mediaType === 'videoMessage') payload = { video: buffer, mimetype, caption: mediaData.caption || undefined };
      else if (mediaType === 'audioMessage') payload = { audio: buffer, mimetype, ptt: Boolean(mediaData.ptt) };
      else if (mediaType === 'documentMessage') payload = { document: buffer, mimetype, fileName: mediaData.fileName || 'saved-media' };
      else payload = { sticker: buffer };

      const destination = sender || from;
      await socket.sendMessage(destination, payload);
      await socket.sendMessage(from, {
        text: redDragon('SAVE MEDIA', ['✅ Replied media saved and sent to your private chat.'], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[SAVE MEDIA] Recovery failed:', error);
      await socket.sendMessage(from, {
        text: redDragon('SAVE ERROR', [error.message || 'Could not recover the replied media.'], footer)
      }, { quoted: msg });
    }
  }
};
