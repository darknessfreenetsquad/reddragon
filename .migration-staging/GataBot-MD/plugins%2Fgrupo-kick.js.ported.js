'use strict';

const { redDragon } = require('../lib/response-style');

function getContextInfo(message = {}) {
  const layers = [message];
  while (layers.length) {
    const layer = layers.shift();
    if (!layer || typeof layer !== 'object') continue;
    if (layer.contextInfo) return layer.contextInfo;
    for (const value of Object.values(layer)) {
      if (value && typeof value === 'object') layers.push(value);
    }
  }
  return {};
}

function normalizeJid(value) {
  return typeof value === 'string' ? value.toLowerCase().split(':')[0] : '';
}

module.exports = {
  // `kick` is already registered by plugins/group.js; use `kick2` to avoid a collision.
  commands: ['kick2', 'echar', 'hechar', 'sacar', 'ban'],

  async run(ctx) {
    const {
      socket, from, msg, prefix = '.', footer = '', isOwner = false,
      isGroup = false, isGroupAdmin = false, isBotAdmin = false, groupMetadata
    } = ctx;

    const reply = async (title, lines, mentions = []) => socket.sendMessage(
      from,
      { text: redDragon(title, lines, footer), ...(mentions.length ? { mentions } : {}) },
      { quoted: msg }
    );

    if (!isGroup) {
      await reply('KICK', ['This command can only be used in a group.']);
      return;
    }
    if (!isOwner && !isGroupAdmin) {
      await reply('KICK', ['Only a group admin or bot owner can remove a participant.']);
      return;
    }
    if (!isBotAdmin) {
      await reply('KICK', ['The bot must be a group admin to remove participants.']);
      return;
    }

    const message = msg?.message || {};
    const contextInfo = getContextInfo(message);
    const mentioned = Array.isArray(contextInfo.mentionedJid)
      ? contextInfo.mentionedJid[0]
      : null;
    const quotedTarget = contextInfo.quotedMessage ? contextInfo.participant : null;
    const target = mentioned || quotedTarget;

    if (!target) {
      await reply('KICK', [`Mention or reply to one participant. Example: ${prefix}kick2 @participant`]);
      return;
    }

    const targetId = normalizeJid(target);
    const botIds = [socket?.user?.id, socket?.user?.lid].map(normalizeJid).filter(Boolean);
    const participants = Array.isArray(groupMetadata?.participants) ? groupMetadata.participants : [];
    const participant = participants.find(item =>
      [item?.id, item?.jid, item?.lid].some(id => normalizeJid(id) === targetId)
    );
    const targetIsAdmin = participant?.admin === 'admin' || participant?.admin === 'superadmin';

    if (botIds.includes(targetId)) {
      await reply('KICK', ['The bot cannot remove itself.']);
      return;
    }
    if (targetIsAdmin) {
      await reply('KICK', ['Group admins are protected from removal by this command.']);
      return;
    }

    try {
      await socket.groupParticipantsUpdate(from, [target], 'remove');
      await reply('KICK', [`Removed @${target.split('@')[0]} from the group.`], [target]);
    } catch (error) {
      console.error('[KICK2] Participant removal failed:', error);
      await reply('KICK FAILED', [
        error?.message || 'WhatsApp rejected the participant removal.',
        'Check the group permissions and try again.'
      ]);
    }
  }
};
