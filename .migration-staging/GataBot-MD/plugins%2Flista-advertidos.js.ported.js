'use strict';

const { redDragon } = require('../lib/response-style');
const { loadUserGroupData } = require('../lib');

const MAX_DISPLAYED_MEMBERS = 100;
const WARNING_LIMIT = 4;

function localPart(jid) {
  return String(jid || '').split('@')[0].split(':')[0] || 'Unknown member';
}

function cleanName(value) {
  return String(value || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 80);
}

function participantName(participant, jid) {
  return cleanName(
    participant?.notify || participant?.name || participant?.verifiedName || localPart(jid)
  );
}

module.exports = {
  commands: ['listaadv', 'listadv', 'adv', 'advlist', 'advlista'],

  async run(ctx) {
    const {
      socket, from, msg, footer, isOwner, isGroup, isGroupAdmin
    } = ctx;

    if (!isGroup) {
      await socket.sendMessage(from, {
        text: redDragon('WARNED MEMBERS', ['This command only works inside a group.'], footer)
      }, { quoted: msg });
      return;
    }

    // Warning records are group-scoped and should only be visible to group admins or the bot owner.
    if (!isOwner && !isGroupAdmin) {
      await socket.sendMessage(from, {
        text: redDragon('WARNED MEMBERS', ['Only a group admin or the bot owner can view this list.'], footer)
      }, { quoted: msg });
      return;
    }

    let metadata = ctx.groupMetadata;
    if (!metadata?.participants) {
      try {
        metadata = await socket.groupMetadata(from);
      } catch (_) {
        metadata = null;
      }
    }

    const participantById = new Map();
    for (const participant of metadata?.participants || []) {
      const id = participant?.id || participant?.jid;
      if (id) participantById.set(String(id), participant);
    }

    let warningData = {};
    try {
      warningData = loadUserGroupData()?.warnings?.[from] || {};
    } catch (error) {
      console.error('[WARNED MEMBERS] Could not read warning data:', error.message);
    }

    const activeWarnings = Object.entries(warningData)
      .map(([jid, value]) => ({ jid, count: Number(value) }))
      .filter(entry => Number.isFinite(entry.count) && entry.count > 0)
      .sort((left, right) => right.count - left.count || left.jid.localeCompare(right.jid));

    const lines = [`Active warned members: ${activeWarnings.length}`];
    if (activeWarnings.length === 0) {
      lines.push('There are no active warnings in this group.');
    } else {
      activeWarnings.slice(0, MAX_DISPLAYED_MEMBERS).forEach(({ jid, count }, index) => {
        const name = participantName(participantById.get(jid), jid);
        lines.push(`${index + 1}. ${name} — ${count}/${WARNING_LIMIT}`);
      });

      if (activeWarnings.length > MAX_DISPLAYED_MEMBERS) {
        lines.push(`Showing the first ${MAX_DISPLAYED_MEMBERS}; ${activeWarnings.length - MAX_DISPLAYED_MEMBERS} more not shown.`);
      }
    }

    await socket.sendMessage(from, {
      text: redDragon('WARNED MEMBERS', lines, footer)
    }, { quoted: msg });
  }
};
