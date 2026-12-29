'use strict';

const path = require('path');

// In staging this file sits one directory deeper than an active plugin.
// The fallback also allows the file to be moved into the project's plugins/ directory.
let redDragon;
for (const candidate of [
  path.join(__dirname, '../../lib/response-style'),
  path.join(__dirname, '../lib/response-style')
]) {
  try {
    ({ redDragon } = require(candidate));
    break;
  } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error;
  }
}

const commands = ['rechazar', 'cancelar', 'decline'];

function normalizeJid(value) {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase().replace(/:\d+(?=@)/, '');
}

function sameUser(left, right) {
  const a = normalizeJid(left);
  const b = normalizeJid(right);
  return Boolean(a && b && a === b);
}

function participantJid(participant) {
  return participant?.id || participant?.jid || participant?.user?.id || '';
}

function resolveTarget(ctx) {
  const msg = ctx.msg || {};
  const mentioned = msg.mentionedJid ||
    msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
  if (mentioned.length) return normalizeJid(mentioned[0]);

  const quotedSender = msg.quoted?.sender ||
    msg.quoted?.key?.participant ||
    msg.message?.extendedTextMessage?.contextInfo?.participant;
  if (quotedSender) return normalizeJid(quotedSender);

  const text = Array.isArray(ctx.args) ? ctx.args.join(' ').trim() : String(ctx.args || '').trim();
  const match = text.match(/(?:^|\s)@?([\d]{5,20}(?::\d+)?(?:@(s\.whatsapp\.net|lid))?)(?:\s|$)/i);
  if (!match) return '';
  const candidate = match[1];
  return normalizeJid(candidate.includes('@') ? candidate : `${candidate}@s.whatsapp.net`);
}

function makeReply(title, lines, ctx) {
  if (typeof redDragon === 'function') {
    return redDragon(title, lines, ctx.footer || '');
  }
  const footer = ctx.footer ? `\n\n${ctx.footer}` : '';
  return `*${title}*\n${lines.join('\n')}${footer}`;
}

async function reply(ctx, title, lines, mentions = []) {
  const text = makeReply(title, lines, ctx);
  await ctx.socket.sendMessage(ctx.from, {
    text,
    ...(mentions.length ? { mentions } : {})
  }, { quoted: ctx.msg });
}

async function run(ctx) {
  const { socket, from, msg = {}, isGroup, groupMetadata } = ctx;
  if (!socket || !from || !msg) return;

  if (!isGroup) {
    return reply(ctx, 'Group command', ['Use this command in the group where the relationship proposal was made.']);
  }

  const actor = normalizeJid(msg.sender || msg.key?.participant || msg.participant);
  const target = resolveTarget(ctx);
  if (!target) {
    return reply(ctx, 'Choose a person to decline', [
      `Mention a group member or reply to their message. Example: ${ctx.prefix || '.'}decline @member`
    ]);
  }

  const participants = Array.isArray(groupMetadata?.participants) ? groupMetadata.participants : [];
  const isMember = participants.some(participant => sameUser(participantJid(participant), target));
  if (!isMember) {
    return reply(ctx, 'Member not found', ['The selected person must be a member of this group.']);
  }

  if (!actor) {
    return reply(ctx, 'Could not identify you', ['The sender could not be determined, so no relationship data was changed.']);
  }
  if (sameUser(target, actor)) {
    return reply(ctx, 'Invalid target', ['You cannot decline a relationship proposal addressed to yourself.']);
  }

  const botJid = normalizeJid(socket.user?.id || socket.user?.jid);
  if (botJid && sameUser(target, botJid)) {
    return reply(ctx, 'Invalid target', ['The bot cannot be selected as a relationship partner.']);
  }

  const db = ctx.db || global.db;
  const users = db?.data?.users;
  if (!users || typeof users !== 'object') {
    return reply(ctx, 'Relationship data unavailable', ['No relationship data is available; nothing was changed.']);
  }

  const targetRecord = users[target];
  if (!targetRecord || !sameUser(targetRecord.pasangan, actor)) {
    return reply(ctx, 'No matching proposal', [
      'You can only decline a relationship proposal that this person has made to you.'
    ], [target]);
  }

  // The original feature clears the proposing person's pending partner field.
  targetRecord.pasangan = '';
  return reply(ctx, 'Proposal declined', [
    `You declined the relationship proposal from @${target.split('@')[0]}.`
  ], [target]);
}

module.exports = { commands, async run(ctx) { return run(ctx); } };
