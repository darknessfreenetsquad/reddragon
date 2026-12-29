'use strict';

const { addExif } = require('../lib/sticker');
const { redDragon } = require('../lib/response-style');
const { downloadMediaMessage } = require('@whiskeysockets/baileys');

const MAX_STICKER_BYTES = 20 * 1024 * 1024;
const USAGE = 'Reply to a WebP sticker with: wm <pack name>|<author>';

function formatReply(ctx, title, lines) {
  return redDragon(title, lines, ctx.footer || '');
}

function sendText(ctx, title, lines) {
  return ctx.socket.sendMessage(
    ctx.from,
    { text: formatReply(ctx, title, lines) },
    { quoted: ctx.msg }
  );
}

function findQuotedMessage(msg, from) {
  // Some wrappers expose a quoted-message helper directly.
  if (msg && msg.quoted) {
    const quoted = msg.quoted.fakeObj || msg.quoted;
    if (quoted.message) return quoted;
  }

  // Raw Baileys messages keep the quoted payload in a nested contextInfo.
  const stack = [msg && msg.message];
  while (stack.length) {
    const current = stack.pop();
    if (!current || typeof current !== 'object') continue;

    const context = current.contextInfo;
    if (context && context.quotedMessage && context.stanzaId) {
      const key = {
        remoteJid: from || (msg && msg.key && msg.key.remoteJid),
        id: context.stanzaId
      };
      if (context.participant) key.participant = context.participant;
      return { key, message: context.quotedMessage };
    }

    for (const value of Object.values(current)) {
      if (value && typeof value === 'object') stack.push(value);
    }
  }
  return null;
}

function findMediaInfo(message) {
  const stack = [message];
  while (stack.length) {
    const current = stack.pop();
    if (!current || typeof current !== 'object') continue;

    for (const [key, value] of Object.entries(current)) {
      if (!value || typeof value !== 'object') continue;
      if (/^(sticker|image|video|document)Message$/i.test(key)) {
        return {
          isSticker: /^stickerMessage$/i.test(key),
          mimetype: value.mimetype || (/^stickerMessage$/i.test(key) ? 'image/webp' : '')
        };
      }
      stack.push(value);
    }
  }
  return null;
}

async function run(ctx) {
  const quoted = findQuotedMessage(ctx.msg, ctx.from);
  if (!quoted) {
    return sendText(ctx, 'Sticker watermark', [USAGE]);
  }

  const mediaInfo = findMediaInfo(quoted.message);
  const mime = quoted.mimetype || (quoted.msg && quoted.msg.mimetype) || (mediaInfo && mediaInfo.mimetype) || '';
  if (!/webp/i.test(mime) || (mediaInfo && !mediaInfo.isSticker && !/webp/i.test(mime))) {
    return sendText(ctx, 'Sticker watermark', ['The quoted message must be a WebP sticker.', USAGE]);
  }

  try {
    const packAndAuthor = Array.isArray(ctx.args)
      ? ctx.args.join(' ')
      : String(ctx.args || '');
    const [rawPackName = '', ...authorParts] = packAndAuthor.split('|');
    const packName = rawPackName.trim();
    const author = authorParts.join('|').trim();

    const buffer = typeof quoted.download === 'function'
      ? await quoted.download()
      : await downloadMediaMessage(quoted, 'buffer', {}, {
          logger: ctx.logger || ctx.socket.logger || console,
          reuploadRequest: ctx.socket.updateMediaMessage
            ? ctx.socket.updateMediaMessage.bind(ctx.socket)
            : undefined
        });

    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw new Error('The quoted sticker could not be downloaded.');
    }
    if (buffer.length > MAX_STICKER_BYTES) {
      throw new Error('The quoted sticker exceeds the 20 MB size limit.');
    }

    const sticker = await addExif(buffer, packName, author);
    await ctx.socket.sendMessage(ctx.from, { sticker }, { quoted: ctx.msg });
  } catch (error) {
    console.error('[sticker-wm] Failed to add sticker metadata:', error);
    return sendText(ctx, 'Sticker watermark failed', ['The sticker could not be updated. Please try again.']);
  }
}

module.exports = {
  commands: ['robar', 'wm'],
  async run(ctx) {
    return run(ctx);
  }
};
