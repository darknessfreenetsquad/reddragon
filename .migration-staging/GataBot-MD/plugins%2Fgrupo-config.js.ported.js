'use strict';

const path = require('path');
const helperPath = path.resolve(__dirname,
  __dirname.split(path.sep).includes('.migration-staging') ? '../../lib/response-style' : '../lib/response-style'
);
const { redDragon } = require(helperPath);

const INVITE_LINK_PATTERN = /(?:https:\/\/)?(?:www\.)?(?:chat\.|wa\.)?whatsapp\.com\/(?:invite\/|joinchat\/)?([0-9A-Za-z]{22,24})/i;
const GROUP_JID_PATTERN = /^[0-9-]+@g\.us$/i;

function reply(ctx, title, lines) {
  return ctx.socket.sendMessage(ctx.from, {
    text: redDragon(title, lines, ctx.footer)
  }, { quoted: ctx.msg });
}

function jidDigits(value) {
  return String(value || '').split('@')[0].split(':')[0].replace(/\D/g, '');
}

function asParticipantJid(value) {
  const raw = String(value || '').trim().replace(/^@/, '');
  if (/^[0-9-]+@(s\.whatsapp\.net|lid)$/i.test(raw)) return raw;
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 7 ? `${digits}@s.whatsapp.net` : null;
}

function participantJid(participant) {
  return participant?.id || participant?.jid || participant?.lid || null;
}

function hasIdentity(participant, candidates) {
  const identities = new Set(candidates.map(jidDigits).filter(Boolean));
  return [participant?.id, participant?.jid, participant?.lid, participant?.phoneNumber, participant?.pn]
    .some(value => identities.has(jidDigits(value)));
}

function actorJids(ctx) {
  return [
    ctx.sender,
    ctx.msg?.key?.participant,
    ctx.msg?.key?.participantAlt,
    ctx.msg?.key?.senderPn,
    ctx.msg?.key?.senderAlt
  ].filter(Boolean);
}

function botJids(socket) {
  return [socket.user?.id, socket.user?.lid, socket.user?.phoneNumber].filter(Boolean);
}

function mentionTargets(ctx) {
  const message = ctx.msg?.message || {};
  const info = message.extendedTextMessage?.contextInfo ||
    message.imageMessage?.contextInfo ||
    message.videoMessage?.contextInfo || {};
  return (info.mentionedJid || []).map(asParticipantJid).filter(Boolean);
}

function resolveTarget(ctx, value) {
  const candidates = [...mentionTargets(ctx)];
  const parsed = asParticipantJid(value);
  if (parsed) candidates.push(parsed);
  return [...new Set(candidates)];
}

function parseAction(value) {
  const action = String(value || '').trim().toLowerCase();
  if (['open', 'opened', 'abierto', 'abrir'].includes(action)) return 'open';
  if (['close', 'closed', 'cerrado', 'cerrar'].includes(action)) return 'close';
  if (['addadmin', 'promote', 'daradmin'].includes(action)) return 'promote';
  if (['removeadmin', 'demote', 'quitaradmin'].includes(action)) return 'demote';
  if (['kick', 'eliminar'].includes(action)) return 'kick';
  if (['approve', 'aprobar'].includes(action)) return 'approve';
  return null;
}

function parseRequest(ctx) {
  const args = [...(ctx.args || [])].map(value => String(value));
  if (ctx.isGroup) {
    return {
      groupId: ctx.from,
      action: parseAction(args[0]),
      target: args[1]
    };
  }

  // Remote group administration is restricted to the bot owner in private chat.
  if (!ctx.isOwner) return { error: 'Only the bot owner can manage a group from private chat.' };

  let groupId = null;
  let rest = [];
  if (String(args[0] || '').toLowerCase() === 'id') {
    groupId = String(args[1] || '').trim();
    rest = args.slice(2);
    if (!GROUP_JID_PATTERN.test(groupId)) {
      return { error: 'Provide a valid group JID after "id" (example: 123456789-123456@g.us).' };
    }
  } else {
    let inviteUrl = String(args[0] || '').trim();
    if (String(args[0] || '').toLowerCase() === 'link') {
      inviteUrl = String(args[1] || '').trim();
      rest = args.slice(2);
    } else {
      rest = args.slice(1);
    }
    const inviteCode = inviteUrl.match(INVITE_LINK_PATTERN)?.[1];
    if (!inviteCode) {
      return { error: 'Use "id <group JID>" or "link <WhatsApp invite URL>" to select a group.' };
    }
    return { inviteCode, rest };
  }

  return { groupId, rest };
}

async function resolveGroupId(ctx, request) {
  if (request.groupId) return request.groupId;
  if (!request.inviteCode) return null;
  if (typeof ctx.socket.groupGetInviteInfo !== 'function') {
    throw new Error('This Baileys connection does not support WhatsApp invite-link lookup. Use a group JID instead.');
  }
  const inviteInfo = await ctx.socket.groupGetInviteInfo(request.inviteCode);
  if (!GROUP_JID_PATTERN.test(String(inviteInfo?.id || ''))) {
    throw new Error('WhatsApp did not return a valid group ID for that invite link.');
  }
  return inviteInfo.id;
}

function normalizedRest(rest) {
  return rest.filter(value => String(value).trim() !== '-');
}

async function run(ctx) {
  const { socket, isOwner, isGroup, isGroupAdmin } = ctx;
  const request = parseRequest(ctx);
  if (request.error) return reply(ctx, 'GROUP CONFIGURATION', [request.error]);

  const rest = normalizedRest(request.rest || []);
  const action = isGroup ? request.action : parseAction(rest[0]);
  const targetToken = isGroup ? request.target : rest[1];
  if (!action) {
    return reply(ctx, 'GROUP CONFIGURATION', [
      'Group use: .groupconfig open|close|promote|demote|kick|approve [@member or number]',
      'Owner in private chat: .groupconfig id <group JID> <action> [number]',
      'Owner in private chat: .groupconfig link <invite URL> <action> [number]',
      'Open/close changes who can send messages; other actions require one target.'
    ]);
  }

  let groupId;
  let metadata;
  try {
    groupId = await resolveGroupId(ctx, request);
    if (!groupId) throw new Error('A target group could not be resolved.');
    metadata = await socket.groupMetadata(groupId);
  } catch (error) {
    console.error('[GROUPCONFIG] Group lookup failed:', error.message);
    return reply(ctx, 'GROUP CONFIGURATION ERROR', [error.message || 'Unable to load this group.']);
  }

  const participants = metadata?.participants || [];
  const remote = !isGroup;
  if (remote && !isOwner) {
    return reply(ctx, 'GROUP CONFIGURATION', ['Only the bot owner can manage a group from private chat.']);
  }

  const actorIsAdmin = isOwner || isGroupAdmin || participants.some(participant =>
    ['admin', 'superadmin'].includes(participant.admin) && hasIdentity(participant, actorJids(ctx))
  );
  if (!remote && !actorIsAdmin) {
    return reply(ctx, 'GROUP CONFIGURATION', ['Only a group admin or the bot owner can use this command.']);
  }

  const botIds = botJids(socket);
  const botIsAdmin = participants.some(participant =>
    ['admin', 'superadmin'].includes(participant.admin) && hasIdentity(participant, botIds)
  );
  if (!botIsAdmin) {
    return reply(ctx, 'GROUP CONFIGURATION', ['The bot account must be a group admin to make this change.']);
  }

  if (action === 'open' || action === 'close') {
    await socket.groupSettingUpdate(groupId, action === 'open' ? 'not_announcement' : 'announcement');
    return reply(ctx, action === 'open' ? 'GROUP OPENED' : 'GROUP CLOSED', [
      action === 'open' ? 'All participants can send messages now.' : 'Only group admins can send messages now.'
    ]);
  }

  const targets = resolveTarget(ctx, targetToken);
  if (targets.length !== 1) {
    return reply(ctx, 'GROUP CONFIGURATION', [
      'Provide exactly one participant number or mention for this action.'
    ]);
  }
  const target = targets[0];

  if (action !== 'approve') {
    const targetParticipant = participants.find(participant => hasIdentity(participant, [target]));
    if (!targetParticipant) {
      return reply(ctx, 'GROUP CONFIGURATION', ['The selected person is not a participant in this group.']);
    }
    const groupOwner = metadata?.owner || metadata?.subjectOwner;
    if ((groupOwner && hasIdentity(targetParticipant, [groupOwner])) || hasIdentity(targetParticipant, botIds)) {
      return reply(ctx, 'GROUP CONFIGURATION', ['The group owner and bot account are protected from role changes or removal.']);
    }
  }

  if (action === 'approve') {
    if (typeof socket.groupRequestParticipantsUpdate !== 'function') {
      return reply(ctx, 'GROUP CONFIGURATION', ['This Baileys connection does not support approving join requests.']);
    }
    await socket.groupRequestParticipantsUpdate(groupId, [target], 'approve');
    return reply(ctx, 'JOIN REQUEST APPROVED', [`Approved @${target.split('@')[0]}.`]);
  }

  const operation = action === 'promote' ? 'promote' : action === 'demote' ? 'demote' : 'remove';
  await socket.groupParticipantsUpdate(groupId, [target], operation);
  const resultText = action === 'promote'
    ? `Granted admin rights to @${target.split('@')[0]}.`
    : action === 'demote'
      ? `Removed admin rights from @${target.split('@')[0]}.`
      : `Removed @${target.split('@')[0]} from the group.`;
  return reply(ctx, 'GROUP MEMBER UPDATED', [resultText]);
}

module.exports = {
  // Use a distinct namespace because plugins/group.js already implements overlapping actions.
  commands: ['groupconfig'],
  async run(ctx) {
    try {
      return await run(ctx);
    } catch (error) {
      console.error('[GROUPCONFIG] Action failed:', error);
      return reply(ctx, 'GROUP CONFIGURATION ERROR', [error.message || 'WhatsApp rejected the requested change.']);
    }
  }
};
