'use strict';

const { downloadContentFromMessage, getContentType } = require('@whiskeysockets/baileys');
const { redDragon } = require('../lib/response-style');

const MAX_MEDIA_BYTES = 20 * 1024 * 1024;
const WRAPPERS = ['ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension', 'documentWithCaptionMessage'];
const MEDIA_TYPES = ['imageMessage', 'videoMessage', 'audioMessage', 'documentMessage', 'stickerMessage'];

function unwrap(content) {
  let value = content;
  for (let i = 0; i < 5; i += 1) {
    const wrapper = WRAPPERS.find(type => value?.[type]?.message);
    if (!wrapper) break;
    value = value[wrapper].message;
  }
  return value;
}

function quotedMessage(message) {
  const content = unwrap(message);
  if (!content) return null;
  const type = getContentType(content);
  return content[type]?.contextInfo?.quotedMessage || null;
}

async function readMedia(media) {
  const stream = await downloadContentFromMessage(media.payload, media.kind.replace(/Message$/i, '').toLowerCase());
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > MAX_MEDIA_BYTES) throw new Error('Media exceeds the 20 MB limit.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function outgoingMedia(media, buffer) {
  const payload = media.payload;
  const caption = payload.caption || '';
  if (media.kind === 'imageMessage') return { image: buffer, ...(caption ? { caption } : {}) };
  if (media.kind === 'videoMessage') return { video: buffer, ...(caption ? { caption } : {}) };
  if (media.kind === 'audioMessage') return { audio: buffer, mimetype: payload.mimetype || 'audio/mpeg', ptt: Boolean(payload.ptt) };
  if (media.kind === 'stickerMessage') return { sticker: buffer };
  return {
    document: buffer,
    mimetype: payload.mimetype || 'application/octet-stream',
    fileName: payload.fileName || 'view-once-file',
    ...(caption ? { caption } : {})
  };
}

module.exports = {
  commands: ['vv'],
  unwrap,
  quotedMessage,
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    try {
      const quoted = quotedMessage(msg?.message);
      const normalized = unwrap(quoted);
      const kind = normalized ? getContentType(normalized) : null;
      if (!kind || !MEDIA_TYPES.includes(kind) || !normalized[kind]) {
        await socket.sendMessage(from, { text: redDragon('VIEW ONCE', ['Reply to a view-once image, video, audio, document, or sticker, then use .vv.'], footer) }, { quoted: msg });
        return;
      }
      const buffer = await readMedia({ kind, payload: normalized[kind] });
      await socket.sendMessage(from, outgoingMedia({ kind, payload: normalized[kind] }, buffer), { quoted: msg });
    } catch (error) {
      console.error('view-once command failed:', error.message);
      await socket.sendMessage(from, { text: redDragon('VIEW ONCE ERROR', [error.message || 'Unable to open this media.'], footer) }, { quoted: msg });
    }
  }
};
