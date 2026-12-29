'use strict';

const { redDragon } = require('../../lib/response-style');

const commands = ['demote', 'quitarpoder', 'quitaradmin'];

function contextInfoOf(msg) {
  const content = msg?.message || {};
  return content.extendedTextMessage?.contextInfo
    || content.imageMessage?.contextInfo
    || content.videoMessage?.contextInfo
    || content.documentMessage?.contextInfo
    || content.buttonsResponseMessage?.contextInfo
    || {};
}

function isValidUserJid(jid) {
  return typeof jid === 'string' && /^\d+@(s\.whatsapp\.net|lid)$/i.test(jid);
}

function resolveTarget(ctx) {
  const info = contextInfoOf(ctx.msg);
  const mentioned = [
    ...(Array.isArray(info.mentionedJid) ? info.mentionedJid : []),
    ...(Array.isArray(ctx.msg?.mentionedJid) ? ctx.msg.mentionedJid : [])
  ].find(isValidUserJid);
  if (mentioned) return mentioned;

  const quotedSender = info.participant || ctx.msg?.quoted?.sender;
  if (isValidUserJid(quotedSender)) return quotedSender;

  const raw = Array.isArray(ctx.args) ? ctx.args.join(' ').trim() : String(ctx.args || '').trim();
  const explicitJid = raw.match(/^\d+@(?:s\.whatsapp\.net|lid)$/i)?.[0];
  if (isValidUserJid(explicitJid)) return explicitJid;

  const number = raw.match(/^@?(\d{8,15})$/)?.[1];
  return number ? `${number}@s.whatsapp.net` : null;
}

function themed(title, lines) {
  return redDragon(title, lines, '');
}

async function reply(ctx, text) {
  return ctx.socket.sendMessage(ctx.from, { text }, { quoted: ctx.msg });
}

async function run(ctx) {
  if (!ctx.isGroup) {
    return reply(ctx, themed('Group only', ['This command can only be used in a group.']));
  }
  if (!ctx.isOwner && !ctx.isGroupAdmin) {
    return reply(ctx, themed('Permission denied', ['Only a group admin or bot owner can demote a participant.']));
  }
  if (!ctx.isBotAdmin) {
    return reply(ctx, themed('Bot needs admin', ['Make the bot a group admin before using this command.']));
  }

  const target = resolveTarget(ctx);
  if (!target) {
    return reply(ctx, themed('Missing participant', [
      'Reply to a participant\'s message, mention them, or provide a phone number.',
      `Example: ${ctx.prefix || '.'}demote @15551234567`
    ]));
  }

  const participants = Array.isArray(ctx.groupMetadata?.participants)
    ? ctx.groupMetadata.participants
    : [];
  const participant = participants.find(entry =>
    [entry.id, entry.jid, entry.lid].filter(Boolean).some(value => value.toLowerCase() === target.toLowerCase())
  );
  if (!participant) {
    return reply(ctx, themed('Participant not found', ['That participant is not listed in this group.']));
  }
  if (!participant.admin) {
    return reply(ctx, themed('Not an admin', ['That participant does not currently have group admin privileges.']));
  }
  if (participant.admin === 'superadmin') {
    return reply(ctx, themed('Action unavailable', ['The group owner cannot be demoted with this command.']));
  }

  try {
    await ctx.socket.groupParticipantsUpdate(ctx.from, [target], 'demote');
    return reply(ctx, themed('Admin privileges removed', [`@${target.split('@')[0]} was demoted.`]));
  } catch (error) {
    return reply(ctx, themed('Demotion failed', [
      'WhatsApp rejected the demotion. Check the bot role and try again.',
      error?.message ? `Details: ${error.message}` : ''
    ]));
  }
}

module.exports = { commands, async run(ctx) { return run(ctx); } };
