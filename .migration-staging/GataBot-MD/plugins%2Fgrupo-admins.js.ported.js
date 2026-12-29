'use strict';

const { redDragon } = require('../lib/response-style');

const commands = ['admins', '@admins', 'dmins'];

async function run(ctx) {
  const {
    socket,
    from,
    msg,
    args,
    prefix,
    footer,
    isOwner,
    isGroup,
    isGroupAdmin,
    groupMetadata
  } = ctx;

  const reply = (title, lines) => socket.sendMessage(from, {
    text: redDragon(title, lines, footer || '')
  }, { quoted: msg });

  if (!isGroup) {
    return reply('Group only', ['This command can only be used in a group.']);
  }

  // This command notifies every group administrator, so only group admins or the bot owner may use it.
  if (!isOwner && !isGroupAdmin) {
    return reply('Permission denied', ['Only a group administrator or the bot owner can request an admin notification.']);
  }

  const request = Array.isArray(args) ? args.join(' ').trim() : '';
  if (!request) {
    return reply('Admin presence request', [`Provide a message to send. Usage: ${prefix || '.'}admins <message>`]);
  }

  const participants = Array.isArray(groupMetadata?.participants) ? groupMetadata.participants : [];
  const admins = participants.filter(participant => participant && participant.admin);
  const adminIds = admins
    .map(participant => participant.id || participant.jid)
    .filter(jid => typeof jid === 'string' && jid.length > 0);
  const ownerJid = typeof groupMetadata?.owner === 'string' ? groupMetadata.owner : '';
  const mentions = [...new Set([...adminIds, ownerJid].filter(Boolean))];

  const adminLines = adminIds.length
    ? adminIds.map((jid, index) => `» ${index + 1}. @${jid.split('@')[0]}`)
    : ['No group administrators were found in the group metadata.'];

  const text = redDragon('Admin presence request', [
    `Request: _${request}_`,
    'Group administrators:',
    ...adminLines
  ], footer || '');

  return socket.sendMessage(from, { text, mentions }, { quoted: msg });
}

module.exports = { commands, run };
