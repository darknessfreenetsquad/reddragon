'use strict';

const { redDragon } = require('../lib/response-style');

const commands = ['promote2', 'daradmin', 'darpoder'];

async function run(ctx) {
  const {
    socket,
    from,
    msg,
    args,
    prefix = '.',
    footer = '',
    isOwner,
    isGroup,
    isGroupAdmin,
    isBotAdmin
  } = ctx;

  const reply = async (title, lines) => socket.sendMessage(
    from,
    { text: redDragon(title, lines, footer) },
    { quoted: msg }
  );

  if (!isGroup) {
    return reply('GROUP ONLY', ['This command can only be used in a group.']);
  }

  if (!isOwner && !isGroupAdmin) {
    return reply('ADMIN ONLY', ['Only a group admin or bot owner can promote a participant.']);
  }

  if (!isBotAdmin) {
    return reply('BOT ADMIN REQUIRED', ['Make the bot a group admin before using this command.']);
  }

  const rawArgs = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
  const messageContent = msg?.message || {};
  const contextInfo = messageContent.extendedTextMessage?.contextInfo
    || messageContent.imageMessage?.contextInfo
    || messageContent.videoMessage?.contextInfo
    || {};
  const mentionedJids = contextInfo.mentionedJid || msg?.mentionedJid || [];
  const quotedParticipant = contextInfo.quotedMessage ? contextInfo.participant : null;

  let target = mentionedJids[0] || quotedParticipant || null;

  if (!target && rawArgs) {
    const jidMatch = rawArgs.match(/[\w.-]+@(?:s\.whatsapp\.net|lid)/i);
    if (jidMatch) {
      target = jidMatch[0];
    } else {
      const digits = rawArgs.replace(/[\s()+.-]/g, '');
      if (!/^\d{8,15}$/.test(digits)) {
        return reply('INVALID NUMBER', ['Provide a valid phone number, mention a participant, or reply to their message.']);
      }
      target = `${digits}@s.whatsapp.net`;
    }
  }

  if (!target) {
    return reply('HOW TO USE', [
      `Reply to a participant or use ${prefix}${commands[0]} @mention.`,
      'You can also provide the participant’s phone number.'
    ]);
  }

  try {
    await socket.groupParticipantsUpdate(from, [target], 'promote');
    return reply('PROMOTION REQUESTED', ['The participant promotion request was sent successfully.']);
  } catch (error) {
    return reply('PROMOTION FAILED', [
      'WhatsApp could not promote that participant. Check that they are in the group and try again.'
    ]);
  }
}

module.exports = { commands, run };
