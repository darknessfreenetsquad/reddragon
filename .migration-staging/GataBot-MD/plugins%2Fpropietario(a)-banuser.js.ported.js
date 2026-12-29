'use strict';

const { redDragon } = require('../lib/response-style');

function findContextInfo(message) {
  let content = message || {};
  for (let depth = 0; depth < 8 && content; depth++) {
    const context = content.extendedTextMessage?.contextInfo;
    if (context) return context;

    const wrapper = content.ephemeralMessage ||
      content.viewOnceMessage ||
      content.viewOnceMessageV2 ||
      content.viewOnceMessageV2Extension ||
      content.documentWithCaptionMessage;
    if (!wrapper?.message) break;
    content = wrapper.message;
  }
  return {};
}

function normalizeUserJid(value) {
  const raw = String(value || '').trim().replace(/^@/, '');
  if (!raw) return null;

  const numeric = raw.match(/^\+?(\d{8,16})$/);
  if (numeric) return `${numeric[1]}@s.whatsapp.net`;

  const jid = raw.match(/^([^@:\s]+)(?::\d+)?@(s\.whatsapp\.net|lid)$/i);
  if (!jid) return null;
  return `${jid[1]}@${jid[2].toLowerCase()}`;
}

function identityKey(value) {
  const jid = normalizeUserJid(value);
  if (!jid) return null;
  const [local, server] = jid.split('@');
  return server === 's.whatsapp.net' ? local.replace(/\D/g, '') : jid.toLowerCase();
}

function findTarget(ctx, args) {
  const info = findContextInfo(ctx.msg?.message);
  const candidates = [
    ...(Array.isArray(info.mentionedJid) ? info.mentionedJid : []),
    info.participant,
    info.participantAlt,
    ...args
  ];
  for (const candidate of candidates) {
    const target = normalizeUserJid(candidate);
    if (target) return target;
  }
  return null;
}

module.exports = {
  commands: ['banuser'],

  async run(ctx) {
    const {
      socket,
      from,
      msg,
      args = [],
      prefix = '.',
      footer,
      isOwner,
      sender,
      getUserConfig,
      setUserConfig
    } = ctx;

    if (!isOwner) {
      await socket.sendMessage(from, {
        text: redDragon('BAN USER', ['Only the bot owner can ban a user.'], footer)
      }, { quoted: msg });
      return;
    }

    if (typeof getUserConfig !== 'function' || typeof setUserConfig !== 'function') {
      await socket.sendMessage(from, {
        text: redDragon('BAN USER', ['Ban storage is unavailable; no changes were made.'], footer)
      }, { quoted: msg });
      return;
    }

    const values = Array.isArray(args) ? args.map(value => String(value)) : String(args || '').split(/\s+/);
    const target = findTarget(ctx, values);
    if (!target) {
      await socket.sendMessage(from, {
        text: redDragon('BAN USER', [
          'Mention a user, reply to their message, or provide their WhatsApp number.',
          `Usage: ${prefix}banuser <@user or number>`
        ], footer)
      }, { quoted: msg });
      return;
    }

    const targetKey = identityKey(target);
    const protectedKeys = [sender, socket.user?.id, socket.user?.lid]
      .map(identityKey)
      .filter(Boolean);
    if (protectedKeys.includes(targetKey)) {
      await socket.sendMessage(from, {
        text: redDragon('BAN USER', ['The bot account and the owner issuing this command are protected.'], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const config = await getUserConfig() || {};
      const bannedUsers = Array.isArray(config.BANNED_USERS) ? [...config.BANNED_USERS] : [];
      const existingKeys = new Set(bannedUsers.map(identityKey).filter(Boolean));
      if (existingKeys.has(targetKey)) {
        await socket.sendMessage(from, {
          text: redDragon('BAN USER', [`${target} is already recorded as banned.`], footer)
        }, { quoted: msg });
        return;
      }

      bannedUsers.push(target);
      await setUserConfig({ ...config, BANNED_USERS: bannedUsers });

      await socket.sendMessage(from, {
        text: redDragon('USER BANNED', [
          `User: ${target}`,
          'The ban was saved to the bot configuration.'
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[BANUSER] Could not save the ban:', error);
      await socket.sendMessage(from, {
        text: redDragon('BAN USER ERROR', ['The ban could not be saved. No success was reported.'], footer)
      }, { quoted: msg });
    }
  }
};
