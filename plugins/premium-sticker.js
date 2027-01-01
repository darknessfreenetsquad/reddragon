'use strict';

/*
 * RedDragon Premium Sticker relay.
 * Reply to a sticker with .premiumsticker (aliases: .prostick, .presticker).
 * The premium field is an experimental protobuf extension and may be ignored
 * by WhatsApp clients or unsupported by the installed Baileys fork.
 */

const {
  proto,
  generateWAMessageFromContent,
  prepareWAMessageMedia,
  downloadMediaMessage,
  normalizeMessageContent
} = require('@whiskeysockets/baileys');
const { redDragon } = require('../lib/response-style');

const MAX_STICKER_BYTES = 5 * 1024 * 1024;

function patchPremiumStickerProto() {
  const stickerType = proto?.Message?.StickerMessage;
  if (!stickerType || stickerType.__redDragonPremiumPatched) return;

  const originalEncode = stickerType.encode;
  const originalFromObject = stickerType.fromObject;
  if (typeof originalEncode !== 'function' || typeof originalFromObject !== 'function') {
    throw new Error('This Baileys build does not expose the StickerMessage protobuf methods required by the premium patch.');
  }

  stickerType.encode = function encodePremiumSticker(message, writer) {
    writer = originalEncode.call(this, message, writer);
    if (message && message.premium != null) writer.uint32(192).int32(message.premium);
    return writer;
  };

  stickerType.fromObject = function fromPremiumStickerObject(object) {
    const output = originalFromObject.call(this, object);
    if (object && object.premium != null) output.premium = object.premium;
    return output;
  };

  Object.defineProperty(stickerType, '__redDragonPremiumPatched', {
    value: true,
    configurable: false,
    enumerable: false
  });
}

function unwrap(message) {
  let current = normalizeMessageContent(message) || message || {};
  for (let i = 0; i < 6; i += 1) {
    const nested = current?.ephemeralMessage?.message ||
      current?.viewOnceMessage?.message ||
      current?.viewOnceMessageV2?.message ||
      current?.documentWithCaptionMessage?.message ||
      current?.editedMessage?.message;
    if (!nested) break;
    current = normalizeMessageContent(nested) || nested;
  }
  return current;
}

function quotedSticker(message) {
  const content = unwrap(message);
  const context = content?.extendedTextMessage?.contextInfo ||
    content?.imageMessage?.contextInfo ||
    content?.videoMessage?.contextInfo ||
    content?.stickerMessage?.contextInfo;
  const quoted = unwrap(context?.quotedMessage);
  return { context, quoted, sticker: quoted?.stickerMessage || null };
}

function silentLogger() {
  return {
    level: 'silent',
    child() { return this; },
    trace() {}, debug() {}, info() {}, warn() {}, error() {}, fatal() {}
  };
}

module.exports = {
  commands: ['premiumsticker', 'prostick', 'presticker'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    const reply = async lines => socket.sendMessage(from, {
      text: redDragon('PREMIUM STICKER', lines, footer)
    }, { quoted: msg });

    if (!ctx.isOwner) {
      return reply(['Only the bot owner can use this experimental sticker relay.']);
    }

    const { context, quoted, sticker } = quotedSticker(msg?.message);
    if (!sticker) {
      return reply(['Reply directly to a WhatsApp sticker with .premiumsticker.']);
    }
    if (typeof socket.waUploadToServer !== 'function') {
      return reply(['The current WhatsApp session does not expose the media uploader.']);
    }

    try {
      patchPremiumStickerProto();
      const quotedKey = {
        remoteJid: from,
        id: context?.stanzaId,
        ...(context?.participant ? { participant: context.participant } : {})
      };
      if (!quotedKey.id) throw new Error('The quoted sticker message ID is missing.');

      const buffer = await downloadMediaMessage(
        { key: quotedKey, message: quoted },
        'buffer',
        {},
        {
          logger: silentLogger(),
          reuploadRequest: failed => socket.updateMediaMessage(failed?.message ? failed : {
            key: quotedKey,
            message: quoted
          })
        }
      );

      if (!Buffer.isBuffer(buffer) || !buffer.length) throw new Error('WhatsApp returned an empty sticker.');
      if (buffer.length > MAX_STICKER_BYTES) throw new Error('Sticker is larger than the 5 MB safety limit.');

      const prepared = await prepareWAMessageMedia(
        { sticker: buffer, isAnimated: Boolean(sticker.isAnimated) },
        { upload: socket.waUploadToServer }
      );
      if (!prepared?.stickerMessage) throw new Error('Baileys did not prepare the sticker message.');

      prepared.stickerMessage.isAnimated = Boolean(sticker.isAnimated);
      if (sticker.width) prepared.stickerMessage.width = sticker.width;
      if (sticker.height) prepared.stickerMessage.height = sticker.height;
      prepared.stickerMessage.premium = 1;

      const generated = generateWAMessageFromContent(
        from,
        { stickerMessage: prepared.stickerMessage },
        { userJid: socket.user?.id }
      );
      await socket.relayMessage(from, generated.message, { messageId: generated.key.id });
      return undefined;
    } catch (error) {
      console.error('[REDDRAGON PREMIUM STICKER]', error);
      return reply([
        'Could not relay the sticker.',
        String(error?.message || error).slice(0, 180),
        'Note: the premium protobuf field is experimental and WhatsApp may ignore it.'
      ]);
    }
  }
};
