'use strict';

const { downloadMediaMessage, downloadContentFromMessage, getContentType } = require('@whiskeysockets/baileys');
const { redDragon } = require('../lib/response-style');

const MAX_MEDIA_BYTES = 20 * 1024 * 1024;
const MAX_CAPTURED_BYTES = 50 * 1024 * 1024;
const MAX_CAPTURED_ITEMS = 50;
const CAPTURE_TTL_MS = 30 * 60 * 1000;
const capturedMedia = new Map();
const pendingCaptures = new Set();
let capturedBytes = 0;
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
  let activeSource = source;
  let media = mediaFromSource(activeSource);
  if (!media) return null;

  const mediaKind = media.kind.replace(/Message$/i, '').toLowerCase();
  const reuploadRequest = failed => {
    if (typeof socket.updateMediaMessage !== 'function') {
      return Promise.reject(new Error('Media re-upload is unavailable.'));
    }
    // Baileys needs the complete original WAMessage, including its key and
    // wrapper envelope, not only the unwrapped media payload.
    return socket.updateMediaMessage(failed?.message ? failed : activeSource);
  };

  const refreshOriginal = async () => {
    if (typeof socket.updateMediaMessage !== 'function') return false;
    const refreshed = await socket.updateMediaMessage(activeSource);
    if (refreshed?.message) {
      activeSource = { key: refreshed.key || activeSource.key, message: refreshed.message };
      media = mediaFromSource(activeSource) || media;
      return true;
    }
    // Some Baileys forks mutate the supplied WAMessage in place.
    const mutated = mediaFromSource(activeSource);
    if (mutated) {
      media = mutated;
      return true;
    }
    return false;
  };

  let lastError = null;
  let buffer = null;

  // View-once messages can arrive without url/directPath. Refresh the complete
  // WAMessage first so Baileys can recover the media route while its key exists.
  if (media.isViewOnce && !media.payload.url && !media.payload.directPath) {
    try {
      await refreshOriginal();
    } catch (error) {
      lastError = error;
      console.warn('[VV] Initial media refresh failed; continuing with the original message:', error.message);
    }
  }

  const downloadWholeMessage = async () => downloadMediaMessage(
    activeSource,
    'buffer',
    {},
    { reuploadRequest }
  );

  try {
    buffer = await downloadWholeMessage();
  } catch (error) {
    lastError = error;
    console.warn('[VV] Primary media download failed:', error.message);
  }

  // Retry once after an explicit refresh. This also handles expired direct
  // paths, not just view-once payloads that arrived without a path.
  if ((!Buffer.isBuffer(buffer) || !buffer.length) && typeof socket.updateMediaMessage === 'function') {
    try {
      await refreshOriginal();
      buffer = await downloadWholeMessage();
    } catch (error) {
      lastError = error;
      console.warn('[VV] Refreshed media download failed:', error.message);
    }
  }

  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    try {
      const stream = await downloadContentFromMessage(
        media.payload,
        mediaKind,
        {},
        { reuploadRequest }
      );
      buffer = await collectStream(stream);
    } catch (error) {
      lastError = error;
      console.warn('[VV] Direct media stream failed:', error.message);
    }
  }

  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    if (!media.payload.mediaKey) {
      throw new Error('WhatsApp did not provide a usable media key. The view-once message may have expired or already been consumed on the linked device.');
    }
    throw new Error(`Unable to retrieve the original media from WhatsApp: ${lastError?.message || 'media download failed'}`);
  }
  if (buffer.length > MAX_MEDIA_BYTES) throw new Error('Media exceeds the 20 MB limit.');
  return { kind: media.kind, payload: media.payload, buffer, isViewOnce: media.isViewOnce };
}

async function downloadSourceV2(socket, source) {
  let activeSource = source;
  let media = mediaFromSource(activeSource);
  if (!media) return null;

  const mediaKind = media.kind.replace(/Message$/i, '').toLowerCase();
  const reuploadRequest = failed => {
    if (typeof socket?.updateMediaMessage !== 'function') {
      return Promise.reject(new Error('Media re-upload is unavailable.'));
    }
    return socket.updateMediaMessage(failed?.message ? failed : activeSource);
  };

  const refresh = async () => {
    if (typeof socket?.updateMediaMessage !== 'function') return false;
    const refreshed = await socket.updateMediaMessage(activeSource);
    if (refreshed?.message) {
      activeSource = { key: refreshed.key || activeSource.key, message: refreshed.message };
      media = mediaFromSource(activeSource) || media;
      return true;
    }
    const current = mediaFromSource(activeSource);
    if (current) media = current;
    return Boolean(current);
  };

  let lastError = null;
  // vv2 deliberately uses the streaming downloader, but it must still refresh
  // missing/expired media paths and provide Baileys with the re-upload hook.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (attempt === 1 || (!media.payload.url && !media.payload.directPath)) {
      try {
        await refresh();
      } catch (error) {
        lastError = error;
        console.warn('[VV2] Media refresh failed; retrying stream recovery:', error.message);
      }
    }

    try {
      const stream = await downloadContentFromMessage(
        media.payload,
        mediaKind,
        {},
        { reuploadRequest }
      );
      if (!stream) throw new Error('WhatsApp returned no media stream.');
      const buffer = await collectStream(stream);
      if (!buffer.length) throw new Error('WhatsApp returned an empty media file.');
      return { kind: media.kind, payload: media.payload, buffer, isViewOnce: media.isViewOnce };
    } catch (error) {
      lastError = error;
      console.warn(`[VV2] Stream download attempt ${attempt + 1} failed:`, error.message);
    }
  }

  throw new Error(`VV2 could not retrieve the media: ${lastError?.message || 'stream download failed'}`);
}

function outgoingMedia(kind, payload, buffer) {
  const caption = payload.caption || 'Saved from view-once message';
  if (kind === 'imageMessage') return { image: buffer, mimetype: payload.mimetype || 'image/jpeg', caption };
  if (kind === 'videoMessage') return { video: buffer, mimetype: payload.mimetype || 'video/mp4', caption };
  if (kind === 'audioMessage') return { audio: buffer, mimetype: payload.mimetype || 'audio/ogg; codecs=opus', ptt: Boolean(payload.ptt) };
  if (kind === 'stickerMessage') return { sticker: buffer };
  return { document: buffer, mimetype: payload.mimetype || 'application/octet-stream', fileName: payload.fileName || 'view-once-file', caption };
}

function captureKey(chatId, messageId) {
  return `${chatId}\u0000${messageId}`;
}

function removeCaptured(key) {
  const existing = capturedMedia.get(key);
  if (!existing) return;
  capturedBytes -= existing.buffer.length;
  capturedMedia.delete(key);
}

function pruneCaptured(now = Date.now()) {
  for (const [key, entry] of capturedMedia) {
    if (now - entry.savedAt > CAPTURE_TTL_MS) removeCaptured(key);
  }
}

function getCapturedMedia(chatId, messageId) {
  pruneCaptured();
  return chatId && messageId ? capturedMedia.get(captureKey(chatId, messageId)) || null : null;
}

function storeCapturedMedia(chatId, messageId, downloaded) {
  if (!Buffer.isBuffer(downloaded?.buffer) || !downloaded.buffer.length || downloaded.buffer.length > MAX_MEDIA_BYTES) return false;
  const key = captureKey(chatId, messageId);
  pruneCaptured();
  removeCaptured(key);
  while (capturedMedia.size >= MAX_CAPTURED_ITEMS || capturedBytes + downloaded.buffer.length > MAX_CAPTURED_BYTES) {
    const oldestKey = capturedMedia.keys().next().value;
    if (!oldestKey) break;
    removeCaptured(oldestKey);
  }
  capturedMedia.set(key, { ...downloaded, savedAt: Date.now() });
  capturedBytes += downloaded.buffer.length;
  return true;
}

async function captureViewOnce(socket, rawMsg, downloaders = {}) {
  const chatId = rawMsg?.key?.remoteJid;
  const messageId = rawMsg?.key?.id;
  if (!chatId || !messageId || chatId === 'status@broadcast' || rawMsg.key.fromMe || !rawMsg.message) return false;
  const key = captureKey(chatId, messageId);
  pruneCaptured();
  if (capturedMedia.has(key) || pendingCaptures.has(key)) return false;

  const source = { key: rawMsg.key, message: rawMsg.message };
  const media = mediaFromSource(source);
  if (!media?.isViewOnce) return false;

  pendingCaptures.add(key);
  try {
    const primary = downloaders.primary || downloadSource;
    const fallback = downloaders.fallback || downloadSourceV2;
    let downloaded = null;
    try {
      downloaded = await primary(socket, source);
    } catch (error) {
      console.warn('[VV] Auto-capture primary download failed; trying vv2 fallback:', error.message);
    }
    if (!Buffer.isBuffer(downloaded?.buffer) || !downloaded.buffer.length) {
      try {
        downloaded = await fallback(socket, source);
      } catch (error) {
        console.warn('[VV] Auto-capture vv2 fallback failed:', error.message);
        return false;
      }
    }
    return storeCapturedMedia(chatId, messageId, downloaded);
  } finally {
    pendingCaptures.delete(key);
  }
}

async function processViewOnce(ctx, downloaders = {}) {
  const { socket, from, msg, footer } = ctx;
  const primaryDownload = downloaders.primary || downloadSource;
  const fallbackDownload = downloaders.fallback || downloadSourceV2;
  const useVv2 = String(ctx.command || '').toLowerCase() === 'vv2';
  if (!ctx.isOwner) {
    await socket.sendMessage(from, {
      text: redDragon('VIEW ONCE', ['Only the bot owner or the paired WhatsApp account can use this command.'], footer)
    }, { quoted: msg });
    return;
  }
  try {
    const quoteContext = contextFromCommand(msg?.message);
    const captured = getCapturedMedia(from, quoteContext?.stanzaId);
    if (captured) {
      await socket.sendMessage(from, outgoingMedia(captured.kind, captured.payload, captured.buffer), { quoted: msg });
      return;
    }

    const sources = getQuotedSource(msg, socket);
    if (!sources) {
      await socket.sendMessage(from, { text: redDragon('VIEW ONCE', ['Reply directly to a view-once photo, video, audio, document or sticker, then use .vv.'], footer) }, { quoted: msg });
      return;
    }

    let lastError = null;
    const trySources = async downloader => {
      for (const source of sources) {
        try {
          const downloaded = await downloader(socket, source);
          if (downloaded) return downloaded;
        } catch (error) {
          lastError = error;
        }
      }
      return null;
    };

    let downloaded = await trySources(useVv2 ? fallbackDownload : primaryDownload);
    if (!downloaded && !useVv2) {
      console.warn('[VV] Primary download failed; trying the vv2 stream fallback.', lastError?.message || 'Unsupported media');
      downloaded = await trySources(fallbackDownload);
    }
    if (!downloaded) throw lastError || new Error('The quoted message does not contain supported media.');
    await socket.sendMessage(from, outgoingMedia(downloaded.kind, downloaded.payload, downloaded.buffer), { quoted: msg });
  } catch (error) {
    console.error('[VV] View-once download failed:', error);
    await socket.sendMessage(from, { text: redDragon('VIEW ONCE ERROR', [error.message || 'Unable to retrieve this media.'], footer) }, { quoted: msg });
  }
}

module.exports = {
  commands: ['vv', 'vv2', 'viewonce', 'vo', 'once', 'rvo'],
  unwrap,
  contextFromCommand,
  getQuotedSource,
  captureViewOnce,
  getCapturedMedia,
  downloadSource,
  downloadSourceV2,
  processViewOnce,
  async run(ctx) { await processViewOnce(ctx); }
};
