'use strict';

let redDragon;
try {
  ({ redDragon } = require('../lib/response-style'));
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
  ({ redDragon } = require('../../lib/response-style'));
}

function unwrapMessage(message) {
  let content = message || {};
  for (let i = 0; i < 8 && content; i++) {
    const wrapper = content.ephemeralMessage ||
      content.viewOnceMessage ||
      content.viewOnceMessageV2 ||
      content.viewOnceMessageV2Extension ||
      content.documentWithCaptionMessage;
    if (!wrapper?.message) break;
    content = wrapper.message;
  }
  return content;
}

function getContextInfo(msg) {
  const content = unwrapMessage(msg?.message);
  return content?.extendedTextMessage?.contextInfo ||
    content?.imageMessage?.contextInfo ||
    content?.videoMessage?.contextInfo ||
    content?.documentMessage?.contextInfo ||
    content?.audioMessage?.contextInfo ||
    content?.stickerMessage?.contextInfo || {};
}

function normalizeJid(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  if (raw.includes('@')) return raw;
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 8 ? `${digits}@s.whatsapp.net` : null;
}

function identityKeys(value) {
  const raw = String(value || '').trim();
  if (!raw) return [];
  const bare = raw.split('@')[0].split(':')[0];
  const digits = bare.replace(/\D/g, '');
  return [raw.toLowerCase(), bare.toLowerCase(), ...(digits.length >= 8 ? [digits] : [])];
}

function sameJid(left, right) {
  const rightKeys = new Set(identityKeys(right));
  return identityKeys(left).some(key => rightKeys.has(key));
}

function toMessageArray(collection) {
  if (!collection) return [];
  if (Array.isArray(collection)) return collection;
  if (typeof collection.array === 'function') {
    const result = collection.array();
    if (Array.isArray(result)) return result;
  }
  if (Array.isArray(collection.messages)) return collection.messages;
  if (collection.messages && typeof collection.messages === 'object') {
    return Object.values(collection.messages);
  }
  if (typeof collection === 'object') return Object.values(collection);
  return [];
}

function cachedGroupMessages(socket, from) {
  const candidates = [
    socket?.store?.messages?.get?.(from),
    socket?.store?.messages?.[from],
    socket?.chats?.[from]?.messages
  ];
  for (const collection of candidates) {
    const messages = toMessageArray(collection).filter(item => item?.key?.id && item.key.remoteJid === from);
    if (messages.length) return messages;
  }
  return [];
}

async function reply(ctx, title, lines) {
  const { socket, from, msg, footer } = ctx;
  await socket.sendMessage(from, {
    text: redDragon(title, lines, footer)
  }, { quoted: msg });
}

module.exports = {
  commands: ['del', 'delete'],
  async run(ctx) {
    const { socket, from, msg, args = [], footer } = ctx;

    if (!ctx.isGroup) {
      await reply(ctx, 'DELETE MESSAGE', ['This command only works in a group.']);
      return;
    }
    if (!ctx.isOwner && !ctx.isGroupAdmin) {
      await reply(ctx, 'DELETE MESSAGE', ['Only a group admin or the bot owner can use this command.']);
      return;
    }
    if (!ctx.isBotAdmin) {
      await reply(ctx, 'DELETE MESSAGE', ['The bot must be a group admin to delete messages.']);
      return;
    }

    const info = getContextInfo(msg);
    const quotedMessageId = info.stanzaId;
    if (quotedMessageId) {
      const quotedKey = {
        remoteJid: info.remoteJid || from,
        fromMe: false,
        id: quotedMessageId,
        participant: info.participant || info.participantAlt
      };
      try {
        await socket.sendMessage(from, { delete: quotedKey });
      } catch (error) {
        console.error('[DELETE MESSAGE] Could not delete the replied-to message:', error);
        await reply(ctx, 'DELETE MESSAGE FAILED', ['WhatsApp could not delete the replied-to message.']);
      }
      return;
    }

    const mentioned = (info.mentionedJid || []).map(normalizeJid).filter(Boolean);
    let target = mentioned[0] || null;
    if (!target && args[0] && String(args[0]).startsWith('+')) {
      target = normalizeJid(args[0]);
    }
    if (!target) {
      await reply(ctx, 'DELETE MESSAGE', [
        'Reply to a message, mention a participant, or provide a phone number starting with +.',
        'Example: .delete @member or .delete +1234567890'
      ]);
      return;
    }

    const messages = cachedGroupMessages(socket, from).filter(item => {
      const author = item.key.participant || item.key.remoteJid;
      return sameJid(author, target);
    });
    if (!messages.length) {
      await reply(ctx, 'DELETE MESSAGE', [
        'No recent cached messages from that participant were found.',
        'Reply to a specific message to delete only that message.'
      ]);
      return;
    }

    const totalToDelete = Math.min(messages.length, 200);
    let deletedCount = 0;
    for (const message of messages.slice(0, totalToDelete)) {
      try {
        await socket.sendMessage(from, { delete: message.key });
        deletedCount++;
        await new Promise(resolve => setTimeout(resolve, 100));
      } catch (error) {
        console.error('[DELETE MESSAGE] Could not delete a cached message:', error);
      }
    }

    const targetLabel = target.split('@')[0];
    const extra = messages.length > totalToDelete
      ? [`Stopped at the safety limit of ${totalToDelete}; additional cached messages were left untouched.`]
      : [];
    await reply(ctx, 'DELETE MESSAGE', [
      `Deleted ${deletedCount} of up to ${totalToDelete} cached message(s) from ${targetLabel}.`,
      ...extra
    ]);
  }
};
