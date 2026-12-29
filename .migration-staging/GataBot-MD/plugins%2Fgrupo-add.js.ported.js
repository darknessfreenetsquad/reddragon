'use strict';

const { redDragon } = require('../lib/response-style');

const COMMAND = 'add2';
const PHONE_JID_RE = /^\d{5,19}@s\.whatsapp\.net$/i;
const LID_JID_RE = /^\d{5,25}@lid$/i;

function unwrapMessage(message) {
  let current = message || {};
  for (let index = 0; index < 8; index++) {
    const wrapper = current.ephemeralMessage || current.viewOnceMessage ||
      current.viewOnceMessageV2 || current.viewOnceMessageV2Extension ||
      current.documentWithCaptionMessage;
    if (!wrapper?.message) break;
    current = wrapper.message;
  }
  return current;
}

function getContextInfo(msg) {
  const message = unwrapMessage(msg?.message);
  return message.extendedTextMessage?.contextInfo ||
    message.imageMessage?.contextInfo ||
    message.videoMessage?.contextInfo ||
    message.documentMessage?.contextInfo ||
    message.audioMessage?.contextInfo ||
    message.stickerMessage?.contextInfo || {};
}

function normalizeRecipient(value) {
  if (typeof value !== 'string') return null;
  const candidate = value.trim().split(':')[0];
  if (PHONE_JID_RE.test(candidate) || LID_JID_RE.test(candidate)) return candidate;
  if (/^\d{5,19}$/.test(candidate)) return `${candidate}@s.whatsapp.net`;
  return null;
}

function identityKeys(values) {
  const keys = new Set();
  for (const value of values.flat().filter(Boolean)) {
    const raw = String(value).trim();
    if (!raw) continue;
    keys.add(raw.split(':')[0].toLowerCase());
    const digits = raw.split('@')[0].split(':')[0].replace(/\D/g, '');
    if (digits.length >= 5) keys.add(digits);
  }
  return keys;
}

function participantIsMatch(participant, identities) {
  const values = [
    participant?.id, participant?.jid, participant?.lid,
    participant?.phoneNumber, participant?.phone_number,
    participant?.pn, participant?.jidAlt
  ];
  return [...identityKeys(values)].some(value => identities.has(value));
}

async function reply(ctx, title, lines) {
  await ctx.socket.sendMessage(ctx.from, {
    text: redDragon(title, lines, ctx.footer)
  }, { quoted: ctx.msg });
}

async function verifyAdminPermissions(ctx) {
  let metadata;
  try {
    metadata = await ctx.socket.groupMetadata(ctx.from);
  } catch (error) {
    console.error('[ADD2] Group permission lookup failed:', error?.message || error);
    await reply(ctx, 'GROUP INVITATION', ['Unable to verify current group permissions. Try again shortly.']);
    return false;
  }

  const participants = metadata?.participants || [];
  const senderIdentities = identityKeys([
    ctx.sender, ctx.msg?.key?.participant, ctx.msg?.key?.participantAlt,
    ctx.msg?.key?.senderPn, ctx.msg?.key?.participantPn, ctx.msg?.key?.senderAlt
  ]);
  const botIdentities = identityKeys([
    ctx.socket.user?.id, ctx.socket.user?.lid, ctx.socket.user?.phoneNumber
  ]);
  const sender = participants.find(participant => participantIsMatch(participant, senderIdentities));
  const bot = participants.find(participant => participantIsMatch(participant, botIdentities));
  const senderIsAdmin = Boolean(ctx.isOwner) || ['admin', 'superadmin'].includes(sender?.admin);
  const botIsAdmin = ['admin', 'superadmin'].includes(bot?.admin);

  if (!senderIsAdmin) {
    await reply(ctx, 'GROUP INVITATION', ['Only a group admin or the bot owner can send an invitation. WhatsApp could not verify your current admin status.']);
    return false;
  }
  if (!botIsAdmin) {
    await reply(ctx, 'GROUP INVITATION', ['The bot account must be a group admin to create an invitation link.']);
    return false;
  }
  return true;
}

module.exports = {
  commands: [COMMAND],

  async run(ctx) {
    const { socket, from, msg, args = [], footer } = ctx;

    if (!ctx.isGroup) {
      await reply(ctx, 'GROUP INVITATION', ['Run this command inside the group you want to invite someone to.']);
      return;
    }

    if (!await verifyAdminPermissions(ctx)) return;

    const contextInfo = getContextInfo(msg);
    const mentions = Array.isArray(contextInfo.mentionedJid) ? contextInfo.mentionedJid : [];
    const quotedCandidates = [
      contextInfo.participant, contextInfo.participantAlt,
      contextInfo.senderPn, contextInfo.senderLid
    ];
    const rawInput = args.join(' ').trim();
    let recipient = null;

    if (mentions.length > 1) {
      await reply(ctx, 'GROUP INVITATION', ['Invite one person at a time. Mention or reply to one participant, or use a single phone number.']);
      return;
    }

    if (mentions.length === 1) {
      recipient = normalizeRecipient(mentions[0]);
    } else {
      recipient = quotedCandidates.map(normalizeRecipient).find(Boolean) || null;
      if (!recipient && /^\d{5,19}$/.test(rawInput)) recipient = normalizeRecipient(rawInput);
    }

    if (!recipient) {
      await reply(ctx, 'GROUP INVITATION', [
        `Usage: ${ctx.prefix || '.'}${COMMAND} <phone number>`,
        'You can also mention or reply to one participant. Enter the phone number with country code, without a plus sign.',
        'This command sends an invitation link; it does not add the person directly.'
      ]);
      return;
    }

    let inviteCode;
    try {
      inviteCode = await socket.groupInviteCode(from);
    } catch (error) {
      console.error('[ADD2] Could not create group invitation:', error?.message || error);
      await reply(ctx, 'GROUP INVITATION', ['Unable to create an invitation link. Confirm the bot is a group admin and try again.']);
      return;
    }

    if (typeof inviteCode !== 'string' || !inviteCode.trim()) {
      await reply(ctx, 'GROUP INVITATION', ['WhatsApp did not return a valid group invitation link.']);
      return;
    }

    const inviteLink = `https://chat.whatsapp.com/${inviteCode}`;
    try {
      await socket.sendMessage(recipient, {
        text: redDragon('GROUP INVITATION', [
          'You have been invited to join a WhatsApp group.',
          inviteLink
        ], footer)
      });
    } catch (error) {
      console.error('[ADD2] Could not send invitation:', error?.message || error);
      await reply(ctx, 'GROUP INVITATION', ['The invitation link was created, but it could not be delivered to that participant.']);
      return;
    }

    await reply(ctx, 'GROUP INVITATION', ['Invitation link sent privately to one participant.']);
  }
};
