'use strict';

const { redDragon } = require('../lib/response-style');

const BLOCK_COMMANDS = new Set(['block', 'bloquear']);
const UNBLOCK_COMMANDS = new Set(['unblock', 'desbloquear']);

function contextInfo(msg) {
  const content = msg?.message || {};
  return content.extendedTextMessage?.contextInfo ||
    content.imageMessage?.contextInfo ||
    content.videoMessage?.contextInfo ||
    content.documentMessage?.contextInfo ||
    content.audioMessage?.contextInfo ||
    content.stickerMessage?.contextInfo || {};
}

function validUserJid(value) {
  return typeof value === 'string' &&
    /^(?:\d{5,20}@s\.whatsapp\.net|[a-zA-Z0-9._-]{1,128}@lid)$/.test(value);
}

function targetFromContext(ctx) {
  const info = contextInfo(ctx.msg);
  const mentioned = Array.isArray(info.mentionedJid) ? info.mentionedJid[0] : null;
  if (validUserJid(mentioned)) return mentioned;

  // In Baileys, the quoted sender is stored in contextInfo.participant.
  if (validUserJid(info.participant)) return info.participant;

  const rawNumber = (Array.isArray(ctx.args) ? ctx.args.join(' ') : String(ctx.args || ''))
    .replace(/\D/g, '');
  if (/^\d{7,15}$/.test(rawNumber)) return `${rawNumber}@s.whatsapp.net`;
  return null;
}

function displayNumber(jid) {
  return jid.split('@')[0].split(':')[0];
}

module.exports = {
  commands: ['block', 'unblock', 'bloquear', 'desbloquear'],
  async run(ctx) {
    const { socket, from, msg, command, prefix, footer, isOwner } = ctx;
    const commandName = String(command || '').toLowerCase();
    const action = BLOCK_COMMANDS.has(commandName) ? 'block' :
      UNBLOCK_COMMANDS.has(commandName) ? 'unblock' : null;

    if (!action) return;
    if (!isOwner) {
      await socket.sendMessage(from, {
        text: redDragon('CONTACT BLOCKING', ['Only the bot owner can block or unblock contacts.'], footer)
      }, { quoted: msg });
      return;
    }

    const target = targetFromContext(ctx);
    if (!target) {
      const usage = action === 'block' ? 'block' : 'unblock';
      await socket.sendMessage(from, {
        text: redDragon('CONTACT BLOCKING', [
          `Usage: ${prefix}${usage} <@user or phone number>`,
          `Example: ${prefix}${usage} 15551234567`
        ], footer)
      }, { quoted: msg });
      return;
    }

    if (typeof socket.updateBlockStatus !== 'function') {
      await socket.sendMessage(from, {
        text: redDragon('CONTACT BLOCKING', ['This WhatsApp connection does not support contact block updates.'], footer)
      }, { quoted: msg });
      return;
    }

    try {
      await socket.updateBlockStatus(target, action);
      const label = action === 'block' ? 'CONTACT BLOCKED' : 'CONTACT UNBLOCKED';
      const verb = action === 'block' ? 'Blocked' : 'Unblocked';
      await socket.sendMessage(from, {
        text: redDragon(label, [`${verb} @\u200b${displayNumber(target)}.`], footer),
        mentions: [target]
      }, { quoted: msg });
    } catch (error) {
      const label = action === 'block' ? 'BLOCK CONTACT FAILED' : 'UNBLOCK CONTACT FAILED';
      await socket.sendMessage(from, {
        text: redDragon(label, ['The contact status could not be updated. Check the number and try again.'], footer)
      }, { quoted: msg });
    }
  }
};
