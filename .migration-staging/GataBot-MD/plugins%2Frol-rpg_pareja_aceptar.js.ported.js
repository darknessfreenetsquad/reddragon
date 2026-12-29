'use strict';

const { redDragon } = require('../../lib/response-style');

const commands = ['aceptar', 'acepto', 'accept'];

function normalizeJid(value) {
  if (typeof value !== 'string') return '';
  let jid = value.trim().replace(/^@/, '');
  if (!jid) return '';
  if (!jid.includes('@')) {
    if (!/^\d{5,20}$/.test(jid)) return '';
    jid = `${jid}@s.whatsapp.net`;
  }
  const at = jid.lastIndexOf('@');
  const user = jid.slice(0, at).split(':')[0];
  const server = jid.slice(at + 1);
  return user && server ? `${user}@${server}`.toLowerCase() : '';
}

function getMessageContext(msg) {
  let message = msg?.message;
  for (let depth = 0; depth < 4 && message; depth += 1) {
    const wrapper = message.ephemeralMessage?.message
      || message.viewOnceMessage?.message
      || message.viewOnceMessageV2?.message;
    if (!wrapper) break;
    message = wrapper;
  }
  return message?.extendedTextMessage?.contextInfo
    || message?.imageMessage?.contextInfo
    || message?.videoMessage?.contextInfo
    || message?.documentMessage?.contextInfo
    || {};
}

function displayName(jid, participants) {
  const participant = participants.find((entry) => normalizeJid(entry.id || entry.jid) === jid);
  return participant?.notify || participant?.name || `@${jid.split('@')[0]}`;
}

async function send(ctx, title, lines, mentions = []) {
  const text = redDragon(title, lines, ctx.footer || '');
  await ctx.socket.sendMessage(ctx.from, {
    text,
    ...(mentions.length ? { mentions } : {})
  }, { quoted: ctx.msg });
}

async function run(ctx) {
  const { socket, from, msg, args = [], isGroup, groupMetadata } = ctx;
  if (!isGroup) {
    return send(ctx, 'Group only', ['This command can only be used in a group.']);
  }

  const participants = Array.isArray(groupMetadata?.participants)
    ? groupMetadata.participants
    : [];
  const sender = normalizeJid(msg?.key?.participant || msg?.participant);
  if (!sender) {
    return send(ctx, 'Unable to identify sender', ['Please try again from the group chat.']);
  }

  const contextInfo = getMessageContext(msg);
  const quotedSender = normalizeJid(contextInfo.participant);
  const mentioned = Array.isArray(contextInfo.mentionedJid)
    ? contextInfo.mentionedJid.map(normalizeJid).find(Boolean)
    : '';
  const firstArg = Array.isArray(args) ? String(args[0] || '') : '';
  const argNumber = firstArg.match(/@?(\d{5,20})(?:@s\.whatsapp\.net)?/i)?.[1] || '';
  const target = mentioned || quotedSender || normalizeJid(argNumber);

  if (!target) {
    return send(ctx, 'Accept a relationship proposal', [
      'Mention the person who proposed, reply to their proposal, or provide their phone number.'
    ]);
  }

  const targetParticipant = participants.find((entry) =>
    normalizeJid(entry.id || entry.jid) === target
  );
  if (!targetParticipant) {
    return send(ctx, 'Group member not found', [
      'The person who proposed must still be a member of this group.'
    ]);
  }
  if (target === sender) {
    return send(ctx, 'Invalid partner', ['You cannot accept a relationship proposal from yourself.']);
  }

  const socketUser = normalizeJid(socket?.user?.id || socket?.user?.jid);
  if (socketUser && target === socketUser) {
    return send(ctx, 'Invalid partner', ['The bot cannot be your partner.']);
  }

  const users = global.db?.data?.users;
  const targetUser = users?.[target]
    || Object.entries(users || {}).find(([jid]) => normalizeJid(jid) === target)?.[1];
  const senderUser = users?.[sender]
    || Object.entries(users || {}).find(([jid]) => normalizeJid(jid) === sender)?.[1];

  if (!targetUser || normalizeJid(targetUser.pasangan) !== sender) {
    return send(ctx, 'No pending proposal', [
      `${displayName(target, participants)} has not proposed to you. Ask them to send a relationship proposal first.`
    ], [target]);
  }
  if (!senderUser) {
    return send(ctx, 'Relationship data unavailable', [
      'Your RPG profile is not initialized, so this proposal cannot be accepted yet.'
    ]);
  }

  // Acceptance updates only the accepting member; the proposal already records the other side.
  senderUser.pasangan = target;
  return send(ctx, 'Relationship confirmed', [
    `Congratulations, ${displayName(target, participants)} and you are now officially a couple.`,
    'Wishing you lasting happiness together.'
  ], [sender, target]);
}

module.exports = { commands, run };
