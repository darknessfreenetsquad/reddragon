'use strict';

const { redDragon } = require('../lib/response-style');

const EVENT_ACTIONS = new Map([
  ['add', 'add'],
  ['invite', 'add'],
  ['welcome', 'add'],
  ['bienvenida', 'add'],
  ['bye', 'remove'],
  ['kick', 'remove'],
  ['leave', 'remove'],
  ['remove', 'remove'],
  ['sacar', 'remove'],
  ['promote', 'promote'],
  ['daradmin', 'promote'],
  ['darpoder', 'promote'],
  ['demote', 'demote'],
  ['quitaradmin', 'demote'],
  ['quitarpoder', 'demote']
]);
const MAX_TARGETS = 5;

function normalizeJid(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const user = raw.split('@')[0].split(':')[0];
  const digits = user.replace(/\D/g, '');
  return digits || user.toLowerCase();
}

function getContextInfo(msg) {
  let content = msg?.message || {};
  for (let i = 0; i < 8 && content; i++) {
    const wrapper = content.ephemeralMessage || content.viewOnceMessage ||
      content.viewOnceMessageV2 || content.viewOnceMessageV2Extension ||
      content.documentWithCaptionMessage;
    if (!wrapper?.message) break;
    content = wrapper.message;
  }
  return content?.extendedTextMessage?.contextInfo ||
    content?.imageMessage?.contextInfo || content?.videoMessage?.contextInfo || {};
}

function toParticipantJid(value) {
  const raw = String(value || '').trim().replace(/^@/, '');
  if (!raw) return null;
  if (/@(s\.whatsapp\.net|lid)$/i.test(raw)) return raw;
  if (raw.includes('@')) return null;
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 8 ? `${digits}@s.whatsapp.net` : null;
}

function collectTargets(ctx) {
  const info = getContextInfo(ctx.msg);
  const candidates = [...(info.mentionedJid || [])];
  // A quoted participant can be used just like an explicit mention.
  if (info.participant) candidates.push(info.participant);
  for (const value of (ctx.args || []).slice(1)) {
    const jid = toParticipantJid(value);
    if (jid) candidates.push(jid);
  }
  return [...new Map(candidates.map(toParticipantJid).filter(Boolean)
    .map(jid => [normalizeJid(jid), jid])).values()].slice(0, MAX_TARGETS);
}

function participantJid(participant) {
  return participant?.id || participant?.jid || participant?.lid || participant?.phoneNumber || null;
}

module.exports = {
  commands: ['simulate', 'simular'],

  async run(ctx) {
    const { socket, from, msg, args = [], footer, isOwner, isGroup, isGroupAdmin, isBotAdmin } = ctx;
    const event = String(args[0] || '').toLowerCase();
    const action = EVENT_ACTIONS.get(event);

    if (!isGroup) {
      await socket.sendMessage(from, {
        text: redDragon('GROUP PARTICIPANT ACTION', ['This command only works inside a WhatsApp group.'], footer)
      }, { quoted: msg });
      return;
    }

    if (!action) {
      await socket.sendMessage(from, {
        text: redDragon('GROUP PARTICIPANT ACTION', [
          'Usage: .simulate <welcome|bye|promote|demote> [@mention]',
          'Accepted actions: welcome/add, bye/remove, promote, or demote.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    // These commands change real group membership or administrator roles.
    if (!isOwner && !isGroupAdmin) {
      await socket.sendMessage(from, {
        text: redDragon('GROUP PARTICIPANT ACTION', ['Only a group admin or bot owner can use this command.'], footer)
      }, { quoted: msg });
      return;
    }
    if (!isBotAdmin) {
      await socket.sendMessage(from, {
        text: redDragon('GROUP PARTICIPANT ACTION', ['The bot must be a group admin before it can change participants or roles.'], footer)
      }, { quoted: msg });
      return;
    }

    const targets = collectTargets(ctx);
    if (!targets.length) {
      await socket.sendMessage(from, {
        text: redDragon('GROUP PARTICIPANT ACTION', [
          'Mention, reply to, or provide the phone number of a participant.',
          `A maximum of ${MAX_TARGETS} participants can be changed per command.`
        ], footer)
      }, { quoted: msg });
      return;
    }

    let metadata;
    try {
      metadata = await socket.groupMetadata(from);
    } catch (error) {
      console.error('[SIMULATE] Could not refresh group participants:', error?.message || error);
      await socket.sendMessage(from, {
        text: redDragon('GROUP PARTICIPANT ACTION', ['Could not verify the current group members. Try again shortly.'], footer)
      }, { quoted: msg });
      return;
    }

    const participants = metadata?.participants || [];
    const membersByIdentity = new Map();
    for (const participant of participants) {
      const jid = participantJid(participant);
      if (jid) membersByIdentity.set(normalizeJid(jid), participant);
    }
    const groupOwner = normalizeJid(metadata?.owner || metadata?.subjectOwner);
    const botIdentities = new Set([socket.user?.id, socket.user?.lid, socket.user?.phoneNumber]
      .map(normalizeJid).filter(Boolean));

    let eligible;
    if (action === 'add') {
      const existing = new Set(membersByIdentity.keys());
      eligible = targets.filter(jid => !existing.has(normalizeJid(jid)) && !botIdentities.has(normalizeJid(jid)));
    } else {
      eligible = targets.filter(jid => {
        const member = membersByIdentity.get(normalizeJid(jid));
        if (!member) return false;
        if (botIdentities.has(normalizeJid(jid)) || (groupOwner && normalizeJid(jid) === groupOwner)) return false;
        if ((action === 'remove' || action === 'demote') && ['admin', 'superadmin'].includes(member.admin)) return false;
        if (action === 'promote' && ['admin', 'superadmin'].includes(member.admin)) return false;
        return true;
      });
    }

    if (!eligible.length) {
      const explanation = action === 'add'
        ? 'No eligible new participants were found. The selected numbers may already be in the group.'
        : 'No eligible group participants were found. Group owners, bot accounts, and administrators are protected from removal or demotion.';
      await socket.sendMessage(from, {
        text: redDragon('GROUP PARTICIPANT ACTION', [explanation], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const result = await socket.groupParticipantsUpdate(from, eligible, action);
      const failures = Array.isArray(result)
        ? result.filter(item => item?.status && ![200, 202].includes(Number(item.status)))
        : [];
      const changed = eligible.length - failures.length;
      const verb = { add: 'Added', remove: 'Removed', promote: 'Promoted', demote: 'Demoted' }[action];
      const lines = [`${verb} ${changed} participant(s).`];
      if (targets.length > eligible.length) {
        lines.push(`${targets.length - eligible.length} selected participant(s) were skipped by the safety checks.`);
      }
      if (failures.length) {
        lines.push(`${failures.length} request(s) failed: ${failures.map(item => item.jid || item.id || 'unknown').join(', ')}`);
      }
      if (!Array.isArray(result)) lines.push('WhatsApp accepted the request; verify the updated group roster.');
      await socket.sendMessage(from, {
        text: redDragon('GROUP PARTICIPANT ACTION', lines, footer)
      }, { quoted: msg });
    } catch (error) {
      console.error(`[SIMULATE] ${action} request failed:`, error?.message || error);
      await socket.sendMessage(from, {
        text: redDragon('GROUP PARTICIPANT ACTION FAILED', [
          error?.message || 'WhatsApp rejected the group change.',
          'Confirm that the bot remains a group admin and try again.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
