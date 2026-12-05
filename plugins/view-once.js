'use strict';

const { downloadMediaMessage, downloadContentFromMessage, getContentType } = require('@whiskeysockets/baileys');
const { redDragon } = require('../lib/response-style');

const MAX_MEDIA_BYTES = 20 * 1024 * 1024;
const WRAPPERS = ['ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension', 'documentWithCaptionMessage'];
const MEDIA_TYPES = ['imageMessage', 'videoMessage', 'audioMessage', 'documentMessage', 'stickerMessage'];

function unwrap(message) {
  let current = message || {};
  let isViewOnce = false;
  for (let i = 0; i < 8 && current; i += 1) {
    const wrapper = WRAPPERS.find(name => current?.[name]?.message);
    if (!wrapper) break;
    if (wrapper.startsWith('viewOnce')) isViewOnce = true;
    current = current[wrapper].message;
  }
  return { content: current, isViewOnce };
}

function contextFromCommand(message) {
  const content = unwrap(message).content || {};
  const type = getContentType(content);
  return (type && content[type]?.contextInfo) ||
    content.extendedTextMessage?.contextInfo ||
    content.imageMessage?.contextInfo ||
    content.videoMessage?.contextInfo ||
    content.documentMessage?.contextInfo ||
    content.audioMessage?.contextInfo ||
    content.stickerMessage?.contextInfo ||
    null;
}

function getQuotedSource(msg, socket) {
  const context = contextFromCommand(msg?.message);
  if (!context?.stanzaId) return null;

  const chatId = msg.key?.remoteJid;
  const cached = socket.__redDragonRecentMessages?.get(chatId)?.get(context.stanzaId);
  const fallbackKey = {
    remoteJid: chatId,
    id: context.stanzaId,
    ...(context.participant ? { participant: context.participant } : {})
  };
  const sources = [];
  if (cached?.message) sources.push({ message: cached.message, key: cached.key || fallbackKey, cached: true });
  if (context.quotedMessage) sources.push({ message: context.quotedMessage, key: fallbackKey, cached: false });
  return sources.length ? sources : null;
}

async function collectStream(stream) {
  const chunks = [];
  let total = 0;
  for await (const chunk of stream) {
    total += chunk.length;
    if (total > MAX_MEDIA_BYTES) throw new Error('Media exceeds the 20 MB limit.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function mediaFromSource(source) {
  const unwrapped = unwrap(source.message);
  const content = unwrapped.content;
  const kind = content ? getContentType(content) : null;
  if (!kind || !MEDIA_TYPES.includes(kind) || !content[kind]) return null;
  return { content, kind, payload: content[kind], isViewOnce: unwrapped.isViewOnce };
}

async function downloadSource(socket, source) {
  let media = mediaFromSource(source);
  if (!media) return null;

  // View-once envelopes may carry a mediaKey but deliberately omit url/directPath.
  // Ask WhatsApp to refresh the original message before calling the downloader,
  // because some Baileys builds reject the missing path before invoking reuploadRequest.
  if (!media.payload.url && !media.payload.directPath && media.payload.mediaKey && typeof socket.updateMediaMessage === 'function') {
    try {
      const refreshed = await socket.updateMediaMessage({ key: source.key, message: source.message });
      if (refreshed?.message) {
        source = { key: refreshed.key || source.key, message: refreshed.message };
        media = mediaFromSource(source) || media;
      }
    } catch (error) {
      console.warn('[VV] Explicit media refresh failed; trying Baileys download recovery:', error.message);
    }
  }

  const mediaKind = media.kind.replace(/Message$/i, '').toLowerCase();
  let buffer = null;
  try {
    buffer = await downloadMediaMessage(
      { key: source.key, message: media.content },
      'buffer',
      {},
      { reuploadRequest: failed => socket.updateMediaMessage ? socket.updateMediaMessage(failed) : Promise.reject(new Error('Media re-upload is unavailable.')) }
    );
  } catch (error) {
    console.warn('[VV] Stored-message download attempt failed:', error.message);
  }

  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    if (!media.payload.mediaKey || !(media.payload.directPath || media.payload.url)) {
      throw new Error('WhatsApp could not refresh the original media. The original message may no longer be available on the linked device.');
    }
    buffer = await collectStream(await downloadContentFromMessage(media.payload, mediaKind));
  }
  if (!Buffer.isBuffer(buffer) || !buffer.length) throw new Error('WhatsApp returned an empty media file.');
  if (buffer.length > MAX_MEDIA_BYTES) throw new Error('Media exceeds the 20 MB limit.');
  return { kind: media.kind, payload: media.payload, buffer, isViewOnce: media.isViewOnce };
}

function outgoingMedia(kind, payload, buffer) {
  const caption = payload.caption || 'Saved from view-once message';
  if (kind === 'imageMessage') return { image: buffer, mimetype: payload.mimetype || 'image/jpeg', caption };
  if (kind === 'videoMessage') return { video: buffer, mimetype: payload.mimetype || 'video/mp4', caption };
  if (kind === 'audioMessage') return { audio: buffer, mimetype: payload.mimetype || 'audio/ogg; codecs=opus', ptt: Boolean(payload.ptt) };
  if (kind === 'stickerMessage') return { sticker: buffer };
  return { document: buffer, mimetype: payload.mimetype || 'application/octet-stream', fileName: payload.fileName || 'view-once-file', caption };
}

module.exports = {
  commands: ['vv', 'viewonce', 'vo', 'once', 'rvo'],
  unwrap,
  contextFromCommand,
  getQuotedSource,
  downloadSource,
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    try {
      const sources = getQuotedSource(msg, socket);
      if (!sources) {
        await socket.sendMessage(from, { text: redDragon('VIEW ONCE', ['Reply directly to a view-once photo, video, audio, document or sticker, then use .vv.'], footer) }, { quoted: msg });
        return;
      }

      let downloaded = null;
      let lastError = null;
      for (const source of sources) {
        try {
          downloaded = await downloadSource(socket, source);
          if (downloaded) break;
        } catch (error) {
          lastError = error;
        }
      }
      if (!downloaded) throw lastError || new Error('The quoted message does not contain supported media.');
      await socket.sendMessage(from, outgoingMedia(downloaded.kind, downloaded.payload, downloaded.buffer), { quoted: msg });
    } catch (error) {
      console.error('[VV] View-once download failed:', error);
      await socket.sendMessage(from, { text: redDragon('VIEW ONCE ERROR', [error.message || 'Unable to retrieve this media.'], footer) }, { quoted: msg });
    }
  }
};
