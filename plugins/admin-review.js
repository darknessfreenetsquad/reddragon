'use strict';

/*
 * RedDragon WhatsApp Group Admin Review.
 * Usage: .adminreview
 *
 * Requests allow_admin_reports for the current group, then reads the
 * interactive group settings to check whether WhatsApp reports the tag.
 * This is an undocumented WhatsApp IQ feature and may not be supported.
 */

const { redDragon } = require('../lib/response-style');

const LOCK_MS = 60_000;
const locks = new Map();

function normalize(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const local = raw.split('@')[0].split(':')[0];
  const digits = local.replace(/\D/g, '');
  return digits || local.toLowerCase();
}

function participantMatches(participant, identities) {
  return [
    participant?.id,
    participant?.jid,
    participant?.lid,
    participant?.phoneNumber,
    participant?.phone_number,
    participant?.pn
  ].map(normalize).filter(Boolean).some(value => identities.has(value));
}

async function send(ctx, title, lines) {
  await ctx.socket.sendMessage(ctx.from, {
    text: redDragon(title, lines, ctx.footer)
  }, { quoted: ctx.msg });
}

module.exports = {
  commands: ['adminreview'],
  async run(ctx) {
    const { socket, from, msg } = ctx;

    if (!ctx.isGroup || !String(from || '').endsWith('@g.us')) {
      await send(ctx, 'ADMIN REVIEW', ['Run .adminreview inside a WhatsApp group.']);
      return;
    }

    let metadata;
    try {
      metadata = await socket.groupMetadata(from);
    } catch (error) {
      await send(ctx, 'ADMIN REVIEW', ['Could not refresh group permissions: ' + String(error?.message || error).slice(0, 140)]);
      return;
    }

    const participants = metadata?.participants || [];
    const senderIds = new Set([
      ctx.sender,
      msg?.key?.participant,
      msg?.key?.participantAlt,
      msg?.key?.senderPn,
      msg?.key?.senderAlt
    ].map(normalize).filter(Boolean));
    const botIds = new Set([
      socket.user?.id,
      socket.user?.lid,
      socket.user?.phoneNumber
    ].map(normalize).filter(Boolean));

    const sender = participants.find(p => participantMatches(p, senderIds));
    const bot = participants.find(p => participantMatches(p, botIds));
    const senderIsAdmin = Boolean(ctx.isOwner) || ['admin', 'superadmin'].includes(sender?.admin);
    const botIsAdmin = ['admin', 'superadmin'].includes(bot?.admin);

    if (!senderIsAdmin) {
      await send(ctx, 'ADMIN REVIEW', ['Only a group admin or the bot owner can request this setting.']);
      return;
    }
    if (!botIsAdmin) {
      await send(ctx, 'ADMIN REVIEW', ['RedDragon must be a group admin first.']);
      return;
    }
    if (typeof socket.query !== 'function') {
      await send(ctx, 'ADMIN REVIEW', ['This Baileys build does not expose the required WhatsApp query method.']);
      return;
    }

    const now = Date.now();
    const lockedAt = locks.get(from) || 0;
    if (now - lockedAt < LOCK_MS) {
      await send(ctx, 'ADMIN REVIEW', ['Duplicate request skipped. Wait before trying again.']);
      return;
    }
    locks.set(from, now);

    try {
      await socket.query({
        tag: 'iq',
        attrs: { type: 'set', xmlns: 'w:g2', to: from },
        content: [{ tag: 'allow_admin_reports', attrs: {} }]
      });

      const response = await socket.query({
        tag: 'iq',
        attrs: { type: 'get', xmlns: 'w:g2', to: from },
        content: [{ tag: 'query', attrs: { request: 'interactive' } }]
      });

      const groupNode = (response?.content || []).find(node => node?.tag === 'group');
      const enabledNode = (groupNode?.content || []).find(node => node?.tag === 'allow_admin_reports');

      if (!groupNode) {
        await send(ctx, 'ADMIN REVIEW', [
          'WhatsApp accepted the request but did not return the group settings needed for verification.',
          'The setting is not confirmed as enabled.'
        ]);
        return;
      }

      await send(ctx, 'ADMIN REVIEW', [
        enabledNode
          ? 'WhatsApp returned allow_admin_reports in the group settings.'
          : 'The setting was not present in the returned group settings.',
        enabledNode
          ? 'Admin Review appears enabled on the server response.'
          : 'Admin Review is not confirmed as enabled.',
        'WhatsApp may change or reject this undocumented feature on some versions.'
      ]);
    } catch (error) {
      locks.delete(from);
      console.error('[REDDRAGON ADMIN REVIEW]', error);
      await send(ctx, 'ADMIN REVIEW ERROR', [String(error?.message || error).slice(0, 180)]);
    }
  }
};
