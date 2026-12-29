'use strict';

const { redDragon } = require('../lib/response-style');

const PIN_ALIASES = ['pin', 'fijar'];
const UNPIN_ALIASES = ['unpin', 'desfijar'];
const commands = [...PIN_ALIASES, ...UNPIN_ALIASES];

function getMessageText(msg) {
  const message = msg?.message || {};
  return message.conversation
    || message.extendedTextMessage?.text
    || message.imageMessage?.caption
    || message.videoMessage?.caption
    || '';
}

function getInvokedCommand(ctx) {
  if (typeof ctx.command === 'string' && ctx.command) return ctx.command.toLowerCase();
  const text = getMessageText(ctx.msg).trim();
  const firstWord = text.split(/\s+/, 1)[0] || '';
  return firstWord.replace(ctx.prefix || '', '').replace(/^\//, '').toLowerCase();
}

function getQuotedKey(ctx) {
  const contextInfo = ctx.msg?.message?.extendedTextMessage?.contextInfo;
  if (!contextInfo?.stanzaId) return null;

  const participant = contextInfo.participant;
  const botId = ctx.socket?.user?.id;
  const normalized = value => (value || '').split(':')[0].split('@')[0];
  const fromMe = Boolean(participant && botId && normalized(participant) === normalized(botId));

  return {
    remoteJid: contextInfo.remoteJid || ctx.from,
    id: contextInfo.stanzaId,
    ...(ctx.isGroup && participant ? { participant } : {}),
    fromMe,
  };
}

function response(title, lines, footer) {
  return redDragon(title, lines, footer);
}

module.exports = {
  commands,

  async run(ctx) {
    const { socket, from, msg, footer, isOwner, isGroup, isGroupAdmin, isBotAdmin } = ctx;
    const command = getInvokedCommand(ctx);
    const shouldPin = PIN_ALIASES.includes(command);

    if (!shouldPin && !UNPIN_ALIASES.includes(command)) return;
    if (!isGroup) {
      return socket.sendMessage(from, {
        text: response('GROUP PIN', ['This command can only be used in a group.'], footer),
      }, { quoted: msg });
    }
    if (!isOwner && !isGroupAdmin) {
      return socket.sendMessage(from, {
        text: response('GROUP PIN', ['Only a group admin or bot owner can change pinned messages.'], footer),
      }, { quoted: msg });
    }
    if (!isBotAdmin) {
      return socket.sendMessage(from, {
        text: response('GROUP PIN', ['I need to be a group admin to change pinned messages.'], footer),
      }, { quoted: msg });
    }

    const key = getQuotedKey(ctx);
    if (!key) {
      const verb = shouldPin ? 'pin' : 'unpin';
      return socket.sendMessage(from, {
        text: response('GROUP PIN', [`Reply to a message to ${verb} it.`], footer),
      }, { quoted: msg });
    }

    try {
      await socket.sendMessage(from, {
        pin: { type: shouldPin ? 1 : 2, key },
      });
      await socket.sendMessage(from, {
        text: response('GROUP PIN', [`Message ${shouldPin ? 'pinned' : 'unpinned'} successfully.`], footer),
      }, { quoted: msg });
    } catch (error) {
      console.error('[group-pin] Failed to update pinned message:', error);
      await socket.sendMessage(from, {
        text: response('GROUP PIN', ['I could not update the pinned message. Check my permissions and try again.'], footer),
      }, { quoted: msg });
    }
  },
};
