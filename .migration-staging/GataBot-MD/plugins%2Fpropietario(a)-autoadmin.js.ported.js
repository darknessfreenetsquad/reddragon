'use strict';

const { redDragon } = require('../../lib/response-style');

function jidKeys(values) {
  const keys = new Set();
  for (const value of values.flat().filter(Boolean)) {
    const raw = String(value).trim().toLowerCase();
    if (!raw) continue;
    keys.add(raw);
    const local = raw.split('@')[0].split(':')[0];
    if (local) keys.add(local);
    const digits = local.replace(/\D/g, '');
    if (digits.length >= 8) keys.add(digits);
  }
  return keys;
}

function sameParticipant(participant, senderJid) {
  const senderKeys = jidKeys([senderJid]);
  const participantKeys = jidKeys([
    participant?.id,
    participant?.jid,
    participant?.lid,
    participant?.phoneNumber,
    participant?.phone_number,
    participant?.pn,
    participant?.jidAlt
  ]);
  return [...participantKeys].some(key => senderKeys.has(key));
}

module.exports = {
  // The source regex intended these common spellings; use explicit loader-safe aliases.
  commands: ['admin', 'atad', 'autoadmin'],

  async run(ctx) {
    const { socket, from, msg, sender, footer, isOwner, isGroup, isBotAdmin } = ctx;

    if (msg?.key?.fromMe) return;

    if (!isOwner) {
      await socket.sendMessage(from, {
        text: redDragon('SELF PROMOTION', ['Only the bot owner can use this command.'], footer)
      }, { quoted: msg });
      return;
    }

    if (!isGroup) {
      await socket.sendMessage(from, {
        text: redDragon('SELF PROMOTION', ['This command only works inside a WhatsApp group.'], footer)
      }, { quoted: msg });
      return;
    }

    if (!isBotAdmin) {
      await socket.sendMessage(from, {
        text: redDragon('SELF PROMOTION', ['The bot account must be a group admin to promote a participant.'], footer)
      }, { quoted: msg });
      return;
    }

    const senderJid = sender || msg?.key?.participant;
    if (!senderJid) {
      await socket.sendMessage(from, {
        text: redDragon('SELF PROMOTION', ['Could not identify your group participant account.'], footer)
      }, { quoted: msg });
      return;
    }

    let metadata;
    try {
      // Refresh participant roles before making this high-impact group change.
      metadata = await socket.groupMetadata(from);
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('SELF PROMOTION', ['Unable to verify the current group members. Try again shortly.'], footer)
      }, { quoted: msg });
      return;
    }

    const participant = (metadata?.participants || []).find(item => sameParticipant(item, senderJid));
    if (!participant) {
      await socket.sendMessage(from, {
        text: redDragon('SELF PROMOTION', ['Your account was not found in the current group member list.'], footer)
      }, { quoted: msg });
      return;
    }

    if (['admin', 'superadmin'].includes(participant.admin)) {
      await socket.sendMessage(from, {
        text: redDragon('SELF PROMOTION', ['You are already a group admin.'], footer)
      }, { quoted: msg });
      return;
    }

    const targetJid = participant.id || participant.jid || participant.lid || senderJid;
    try {
      const result = await socket.groupParticipantsUpdate(from, [targetJid], 'promote');
      const failed = Array.isArray(result) && result.some(item =>
        item?.status && ![200, 202].includes(Number(item.status))
      );
      await socket.sendMessage(from, {
        text: redDragon(failed ? 'SELF PROMOTION FAILED' : 'SELF PROMOTION', [
          failed
            ? 'WhatsApp rejected the promotion request. Confirm that the bot is a group admin and try again.'
            : 'You have been promoted to group admin.',
          ...(!Array.isArray(result) && !failed ? ['WhatsApp accepted the request; verify your updated group role.'] : [])
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('SELF PROMOTION FAILED', [
          error?.message || 'WhatsApp rejected the promotion request.',
          'Confirm that the bot is a group admin and try again.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
