'use strict';

const {
  downloadMediaMessage,
  downloadContentFromMessage,
  getContentType
} = require('@whiskeysockets/baileys');
const { redDragon } = require('../lib/response-style');

const MAX_MEDIA_BYTES = 20 * 1024 * 1024;
const WRAPPERS = [
  'ephemeralMessage',
  'viewOnceMessage',
  'viewOnceMessageV2',
  'viewOnceMessageV2Extension',
  'documentWithCaptionMessage'
];
const MEDIA_TYPES = ['imageMessage', 'videoMessage', 'audioMessage', 'documentMessage', 'stickerMessage'];

function unwrap(content) {
  let value = content;
  let isViewOnce = false;
  for (let i = 0; i < 8 && value; i += 1) {
    const wrapper = WRAPPERS.find(type => value?.[type]?.message);
    if (!wrapper) break;
    if (wrapper.startsWith('viewOnce')) isViewOnce = true;
    value = value[wrapper].message;
  }
  return { content: value, isViewOnce };
}

function getQuotedSource(msg) {
  const message = msg?.message || {};
  const top = getContentType(message);
  const topPayload = top ? message[top] : null;
  const context = topPayload?.contextInfo ||
    message.extendedTextMessage?.contextInfo ||
    message.imageMessage?.contextInfo ||
    message.videoMessage?.contextInfo ||
    message.documentMessage?.contextInfo ||
    message.audioMessage?.contextInfo ||
    message.stickerMessage?.contextInfo;

  if (!context?.quotedMessage) return null;
  return {
    quoted: context.quotedMessage,
    context,
    key: {
      remoteJid: msg.key?.remoteJid,
      id: context.stanzaId,
      ...(context.participant ? { participant: context.participant } : {})
    }
  };
}

async function collectStream(stream) {
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > MAX_MEDIA_BYTES) throw new Error('Media exceeds the 20 MB limit.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function downloadMedia(socket, key, content, kind, payload) {
  const wrappedMessage = { key, message: content };
  try {
    // Baileys' message downloader can refresh expired media URLs through
    // updateMediaMessage, which direct downloadContentFromMessage cannot do.
    const buffer = await downloadMediaMessage(
      wrappedMessage,
      'buffer',
      {},
      {
        reuploadRequest: failedMessage => socket.updateMediaMessage
          ? socket.updateMediaMessage(failedMessage)
          : Promise.reject(new Error('Media URL expired and re-upload is unavailable.'))
      }
    );
    if (Buffer.isBuffer(buffer) && buffer.length) {
      if (buffer.length > MAX_MEDIA_BYTES) throw new Error('Media exceeds the 20 MB limit.');
      return buffer;
    }
  } catch (error) {
    console.warn('[VV] Baileys message download failed; trying direct media stream:', error.message);
  }

  if (!payload?.mediaKey || !(payload?.directPath || payload?.url)) {
    throw new Error('WhatsApp did not provide downloadable media data. Try replying to the original view-once message again.');
  }
  const stream = await downloadContentFromMessage(payload, kind);
  return collectStream(stream);
}

function outgoingMedia(kind, payload, buffer) {
  const caption = payload.caption || 'Saved from view-once message';
  if (kind === 'imageMessage') return { image: buffer, mimetype: payload.mimetype || 'image/jpeg', caption };
  if (kind === 'videoMessage') return { video: buffer, mimetype: payload.mimetype || 'video/mp4', caption };
  if (kind === 'audioMessage') return { audio: buffer, mimetype: payload.mimetype || 'audio/ogg; codecs=opus', ptt: Boolean(payload.ptt) };
  if (kind === 'stickerMessage') return { sticker: buffer };
  return {
    document: buffer,
    mimetype: payload.mimetype || 'application/octet-stream',
    fileName: payload.fileName || 'view-once-file',
    caption
  };
}

module.exports = {
  commands: ['vv', 'viewonce', 'vo', 'once', 'rvo'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    try {
      const source = getQuotedSource(msg);
      if (!source) {
        await socket.sendMessage(from, {
          text: redDragon('VIEW ONCE', ['Reply directly to a view-once photo, video, audio, document or sticker, then use .vv.'], footer)
        }, { quoted: msg });
        return;
      }

      const unwrapped = unwrap(source.quoted);
      const content = unwrapped.content;
      const kind = content ? getContentType(content) : null;
      if (!kind || !MEDIA_TYPES.includes(kind) || !content[kind]) {
        await socket.sendMessage(from, {
          text: redDragon('VIEW ONCE', ['The replied message does not contain supported view-once media. Reply to the original photo, video or audio message.'], footer)
        }, { quoted: msg });
        return;
      }

      const payload = content[kind];
      const buffer = await downloadMedia(socket, source.key, content, kind.replace(/Message$/i, '').toLowerCase(), payload);
      await socket.sendMessage(from, outgoingMedia(kind, payload, buffer), { quoted: msg });
    } catch (error) {
      console.error('[VV] View-once download failed:', error);
      await socket.sendMessage(from, {
        text: redDragon('VIEW ONCE ERROR', [error.message || 'Unable to retrieve this media.'], footer)
      }, { quoted: msg });
    }
  }
};
