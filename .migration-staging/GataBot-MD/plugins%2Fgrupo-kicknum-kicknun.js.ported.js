'use strict';

// Adapted from GataBot-MD plugins/grupo-kicknum-kicknun.js.
// Prefix-based removals are high-impact moderation actions; see the permission
// checks and per-run safety limit below.

const { redDragon } = require('../lib/response-style');

const MAX_REMOVALS_PER_RUN = 20;
const WAIT_BEFORE_REMOVAL_MS = 2000;
const WAIT_AFTER_REMOVAL_MS = 10000;

function wait(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

function participantJid(participant) {
  return participant?.id || participant?.jid || null;
}

function phoneDigits(participant) {
  const jid = participantJid(participant);
  if (typeof jid !== 'string' || !jid.endsWith('@s.whatsapp.net')) return '';
  return jid.split('@')[0].split(':')[0].replace(/\D/g, '');
}

function isAdmin(participant) {
  return ['admin', 'superadmin'].includes(participant?.admin);
}

async function send(ctx, title, lines, mentions) {
  const { socket, from, msg, footer } = ctx;
  const content = { text: redDragon(title, lines, footer) };
  if (mentions?.length) content.mentions = mentions;
  await socket.sendMessage(from, content, { quoted: msg });
}

async function getCurrentGroupMetadata(ctx) {
  try {
    return await ctx.socket.groupMetadata(ctx.from);
  } catch (error) {
    console.error('[PREFIX MODERATION] Could not refresh group metadata:', error);
    await send(ctx, 'GROUP PREFIX', ['Unable to refresh this group’s member list. Try again shortly.']);
    return null;
  }
}

module.exports = {
  commands: ['listanum', 'kicknum'],

  async run(ctx) {
    const { socket, from, args = [], command, prefix = '.', isGroup, isOwner, isGroupAdmin, isBotAdmin } = ctx;

    if (!isGroup) {
      await send(ctx, 'GROUP PREFIX', ['This command only works inside a WhatsApp group.']);
      return;
    }

    const rawPrefix = String(args[0] || '').trim();
    const phonePrefix = rawPrefix.replace(/^\+/, '');
    if (!/^\d{1,15}$/.test(phonePrefix)) {
      await send(ctx, 'GROUP PREFIX', [
        `Usage: ${prefix}${command} <country or area code>`,
        `Example: ${prefix}${command} 593`
      ]);
      return;
    }

    if (command === 'kicknum') {
      if (!isOwner && !isGroupAdmin) {
        await send(ctx, 'PREFIX REMOVAL DENIED', ['Only a group admin or bot owner can remove members by phone prefix.']);
        return;
      }
      if (!isBotAdmin) {
        await send(ctx, 'PREFIX REMOVAL DENIED', ['The bot must be a group admin before it can remove group members.']);
        return;
      }
    }

    const metadata = await getCurrentGroupMetadata(ctx);
    if (!metadata) return;
    const participants = Array.isArray(metadata.participants) ? metadata.participants : [];
    const matches = participants.filter(participant => phoneDigits(participant).startsWith(phonePrefix));

    if (!matches.length) {
      await send(ctx, 'GROUP PREFIX', [`No group members were found with the phone prefix +${phonePrefix}.`]);
      return;
    }

    if (command === 'listanum') {
      const lines = [
        `Members in this group with phone prefix +${phonePrefix}:`,
        ...matches.map(participant => `• @${phoneDigits(participant)}`)
      ];
      const mentions = matches.map(participantJid).filter(Boolean);
      await send(ctx, 'PHONE PREFIX MATCHES', lines, mentions);
      return;
    }

    if (command !== 'kicknum') return;

    const botJids = new Set([socket.user?.id, socket.user?.lid, socket.user?.phoneNumber].filter(Boolean));
    const groupOwner = metadata.owner || metadata.subjectOwner || null;
    const protectedJids = new Set([...botJids, groupOwner].filter(Boolean));
    const eligible = matches.filter(participant => {
      const jid = participantJid(participant);
      return jid && !isAdmin(participant) && !protectedJids.has(jid);
    });

    if (!eligible.length) {
      await send(ctx, 'PREFIX REMOVAL', ['Every matching member is an admin, the group owner, or the bot account; no one was removed.']);
      return;
    }

    const targets = eligible.slice(0, MAX_REMOVALS_PER_RUN);
    const omittedCount = eligible.length - targets.length;
    await send(ctx, 'PREFIX REMOVAL STARTED', [
      `Found ${eligible.length} removable member(s) with phone prefix +${phonePrefix}.`,
      `This run will attempt to remove at most ${MAX_REMOVALS_PER_RUN}; admins, the group owner, and the bot are protected.`,
      'Removal is throttled to one member at a time.'
    ]);

    let removed = 0;
    const failures = [];
    for (let index = 0; index < targets.length; index++) {
      const participant = targets[index];
      const jid = participantJid(participant);
      await wait(WAIT_BEFORE_REMOVAL_MS);
      try {
        const result = await socket.groupParticipantsUpdate(from, [jid], 'remove');
        const item = Array.isArray(result) ? result[0] : null;
        const status = item?.status == null ? null : Number(item.status);
        if (status != null && ![200, 202].includes(status)) {
          failures.push(`@${phoneDigits(participant)} (status ${status})`);
        } else {
          removed++;
        }
      } catch (error) {
        console.error(`[PREFIX REMOVAL] Failed to remove ${jid}:`, error);
        failures.push(`@${phoneDigits(participant)}`);
      }
      await wait(WAIT_AFTER_REMOVAL_MS);
    }

    await send(ctx, 'PREFIX REMOVAL COMPLETE', [
      `Successfully removed: ${removed}.`,
      `Failed or unconfirmed: ${failures.length}.`,
      ...(failures.length ? [`Check these members: ${failures.join(', ')}`] : []),
      ...(omittedCount ? [`${omittedCount} additional match(es) were left untouched because this run is limited to ${MAX_REMOVALS_PER_RUN} removals.`] : [])
    ], failures.length ? targets.map(participantJid).filter(Boolean) : undefined);
  }
};
