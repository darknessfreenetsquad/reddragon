'use strict';

const { redDragon } = require('../../lib/response-style');

const commands = ['desbanearuser', 'desbanearusuario', 'desbanear'];

function findContextInfo(message) {
  const pending = [message];
  const seen = new Set();

  while (pending.length) {
    const value = pending.pop();
    if (!value || typeof value !== 'object' || seen.has(value)) continue;
    seen.add(value);

    if (value.contextInfo) return value.contextInfo;
    for (const child of Object.values(value)) {
      if (child && typeof child === 'object') pending.push(child);
    }
  }
  return {};
}

function validWhatsAppJid(value) {
  return typeof value === 'string' && /^\d{7,15}@s\.whatsapp\.net$/.test(value);
}

function phoneJid(value) {
  const input = String(value || '').trim();
  const match = input.match(/^@?\+?(\d{7,15})(?:@s\.whatsapp\.net)?$/);
  return match ? `${match[1]}@s.whatsapp.net` : null;
}

function themedReply(title, lines) {
  return redDragon(title, lines);
}

async function run(ctx) {
  const { socket, from, msg, args = [], prefix } = ctx;

  if (ctx.isOwner !== true) {
    return socket.sendMessage(from, {
      text: themedReply('OWNER ACCESS REQUIRED', ['Only the bot owner can change a global user ban.'], prefix)
    }, { quoted: msg });
  }

  const contextInfo = findContextInfo(msg?.message);
  const argument = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
  let userJid = null;

  if (argument) {
    userJid = phoneJid(argument);
  } else {
    const mentioned = Array.isArray(contextInfo.mentionedJid)
      ? contextInfo.mentionedJid.find(validWhatsAppJid)
      : null;
    const quoted = validWhatsAppJid(contextInfo.participant) ? contextInfo.participant : null;
    userJid = mentioned || quoted;
  }

  if (!userJid) {
    return socket.sendMessage(from, {
      text: themedReply('INVALID OR MISSING USER', [
        `Provide a WhatsApp phone number, mention a user, or reply to their message.`,
        `Example: ${prefix || '.'}desbanearuser 15551234567`
      ], prefix)
    }, { quoted: msg });
  }

  const users = global.db?.data?.users;
  if (!users || typeof users !== 'object') {
    return socket.sendMessage(from, {
      text: themedReply('UNBAN NOT COMPLETED', ['The user database is unavailable; no changes were made.'], prefix)
    }, { quoted: msg });
  }

  // This changes one persistent global ban flag; access is restricted to the owner above.
  users[userJid] = users[userJid] || {};
  users[userJid].banned = false;

  const number = userJid.split('@')[0];
  return socket.sendMessage(from, {
    text: themedReply('USER UNBANNED', [`@${number} is no longer banned from using the bot.`], prefix),
    mentions: [userJid]
  }, { quoted: msg });
}

module.exports = { commands, run };
