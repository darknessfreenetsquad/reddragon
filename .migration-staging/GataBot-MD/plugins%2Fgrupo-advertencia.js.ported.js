'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const projectRoot = path.basename(path.dirname(__dirname)) === '.migration-staging'
  ? path.resolve(__dirname, '..', '..')
  : path.resolve(__dirname, '..');
const { redDragon } = require(path.join(projectRoot, 'lib', 'response-style'));

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(projectRoot, 'data'));
const WARNINGS_FILE = path.join(DATA_DIR, 'group-warnings.json');
const MAX_WARNING_RECORDS = 10000;
let writeQueue = Promise.resolve();

function unwrapMessage(message) {
  let content = message || {};
  for (let i = 0; i < 8; i++) {
    const nested = content.ephemeralMessage?.message ||
      content.viewOnceMessage?.message ||
      content.viewOnceMessageV2?.message ||
      content.viewOnceMessageV2Extension?.message ||
      content.documentWithCaptionMessage?.message;
    if (!nested) break;
    content = nested;
  }
  return content;
}

function messageContext(msg) {
  const content = unwrapMessage(msg?.message);
  return content.extendedTextMessage?.contextInfo ||
    content.imageMessage?.contextInfo ||
    content.videoMessage?.contextInfo ||
    content.documentMessage?.contextInfo || {};
}

function jidNumber(value) {
  return String(value || '').split('@')[0].split(':')[0].replace(/\D/g, '');
}

function participantValues(participant) {
  return [
    participant?.id, participant?.jid, participant?.lid,
    participant?.phoneNumber, participant?.phone_number,
    participant?.pn, participant?.jidAlt
  ].filter(value => typeof value === 'string' && value);
}

function hasIdentity(values, candidates) {
  const wantedRaw = new Set(candidates.map(value => String(value || '').toLowerCase()).filter(Boolean));
  const wantedNumbers = new Set(candidates.map(jidNumber).filter(number => number.length >= 8));
  return values.some(value => {
    const raw = String(value).toLowerCase();
    const number = jidNumber(raw);
    return wantedRaw.has(raw) || (number.length >= 8 && wantedNumbers.has(number));
  });
}

function isSameParticipant(participant, candidates) {
  return hasIdentity(participantValues(participant), candidates);
}

function normalizeExplicitTarget(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  if (raw.includes('@')) return raw;
  const number = raw.replace(/[\s()+-]/g, '').replace(/^@/, '');
  return /^\d{8,20}$/.test(number) ? `${number}@s.whatsapp.net` : null;
}

async function readWarningState() {
  try {
    const state = JSON.parse(await fs.readFile(WARNINGS_FILE, 'utf8'));
    if (!state || typeof state !== 'object' || !state.counts || typeof state.counts !== 'object') {
      throw new Error('Warning data has an invalid format.');
    }
    return state;
  } catch (error) {
    if (error.code === 'ENOENT') return { counts: {} };
    throw error;
  }
}

async function changeWarningCount(recordKey, update) {
  const operation = writeQueue.catch(() => {}).then(async () => {
    const state = await readWarningState();
    const counts = state.counts;
    const current = Number.isInteger(counts[recordKey]) ? counts[recordKey] : 0;
    const next = Math.max(0, Math.min(4, update(current)));

    if (!Object.prototype.hasOwnProperty.call(counts, recordKey) && Object.keys(counts).length >= MAX_WARNING_RECORDS) {
      delete counts[Object.keys(counts)[0]];
    }
    counts[recordKey] = next;

    await fs.mkdir(DATA_DIR, { recursive: true });
    const temporary = `${WARNINGS_FILE}.${process.pid}.tmp`;
    await fs.writeFile(temporary, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
    await fs.rename(temporary, WARNINGS_FILE);
    return next;
  });
  writeQueue = operation;
  return operation;
}

async function reply(ctx, title, lines, extra = {}) {
  const { socket, from, msg, footer } = ctx;
  await socket.sendMessage(from, {
    text: redDragon(title, lines, footer),
    ...extra
  }, { quoted: msg });
}

module.exports = {
  commands: ['advertir', 'advertencia', 'advertencias', 'warn', 'warning'],

  async run(ctx) {
    const { socket, from, msg, args = [], footer, isGroup, isOwner } = ctx;

    if (!isGroup || !String(from || '').endsWith('@g.us')) {
      await reply(ctx, 'GROUP WARNING', ['Run this command inside a WhatsApp group.']);
      return;
    }

    if (!isOwner && !ctx.isGroupAdmin) {
      await reply(ctx, 'GROUP WARNING', ['Only a group admin or the bot owner can issue warnings.']);
      return;
    }

    let metadata;
    try {
      // Refresh permissions and membership before performing moderation.
      metadata = await socket.groupMetadata(from);
    } catch (error) {
      console.error('[WARNING] Could not refresh group metadata:', error.message);
      await reply(ctx, 'GROUP WARNING', ['Unable to verify current group permissions. Try again shortly.']);
      return;
    }

    const participants = metadata?.participants || [];
    const senderCandidates = [ctx.sender, msg?.key?.participant, msg?.key?.participantAlt].filter(Boolean);
    const botCandidates = [socket.user?.id, socket.user?.lid, socket.user?.phoneNumber].filter(Boolean);
    const senderParticipant = participants.find(participant => isSameParticipant(participant, senderCandidates));
    const botParticipant = participants.find(participant => isSameParticipant(participant, botCandidates));
    const senderIsAdmin = Boolean(isOwner) || ['admin', 'superadmin'].includes(senderParticipant?.admin);
    const botIsAdmin = ['admin', 'superadmin'].includes(botParticipant?.admin);

    if (!senderIsAdmin) {
      await reply(ctx, 'GROUP WARNING', ['Only a verified group admin or the bot owner can issue warnings.']);
      return;
    }
    if (!botIsAdmin) {
      await reply(ctx, 'GROUP WARNING', ['The bot must be a group admin before it can remove participants at the warning limit.']);
      return;
    }

    const info = messageContext(msg);
    const candidates = [
      ...(Array.isArray(info.mentionedJid) ? info.mentionedJid : []),
      info.participant,
      info.participantAlt
    ].filter(Boolean);
    const explicitTarget = normalizeExplicitTarget(args[0]);
    if (!candidates.length && explicitTarget) candidates.push(explicitTarget);

    if (!candidates.length) {
      await reply(ctx, 'GROUP WARNING', [
        `Usage: ${ctx.prefix || '.'}warn @member <reason>`,
        'Mention a participant, reply to their message, or provide their phone number.'
      ]);
      return;
    }

    const targetParticipant = participants.find(participant => isSameParticipant(participant, candidates));
    const target = targetParticipant?.id || targetParticipant?.jid || null;
    if (!target) {
      await reply(ctx, 'GROUP WARNING', ['The selected target is not a current group participant.']);
      return;
    }

    const ownerCandidates = [metadata.owner, metadata.subjectOwner, ctx.ownerNumber]
      .filter(Boolean)
      .map(value => String(value).includes('@') ? value : `${String(value).replace(/\D/g, '')}@s.whatsapp.net`);
    const targetIsProtected = ['admin', 'superadmin'].includes(targetParticipant.admin) ||
      isSameParticipant(targetParticipant, botCandidates) ||
      (ownerCandidates.length > 0 && isSameParticipant(targetParticipant, ownerCandidates));
    if (targetIsProtected) {
      await reply(ctx, 'GROUP WARNING', ['Group admins, the group owner, and the bot account are protected from this automatic removal feature.']);
      return;
    }

    const providedReason = args.slice(explicitTarget ? 1 : 0).join(' ').trim();
    if (!providedReason) {
      await reply(ctx, 'GROUP WARNING', [
        `Usage: ${ctx.prefix || '.'}warn @member <reason>`,
        'Include a short reason for the warning.'
      ]);
      return;
    }

    let warningCount;
    try {
      const recordKey = JSON.stringify([from, target]);
      warningCount = await changeWarningCount(recordKey, count => count + 1);
    } catch (error) {
      console.error('[WARNING] Could not persist warning count:', error.message);
      await reply(ctx, 'GROUP WARNING', ['The warning could not be recorded because local warning storage is unavailable. No moderation action was taken.']);
      return;
    }

    await reply(ctx, 'GROUP WARNING', [
      `Warning issued to @${jidNumber(target) || target.split('@')[0]}.`,
      `Reason: ${providedReason}`,
      `Warnings: ${warningCount}/4`
    ], { mentions: [target] });

    if (warningCount < 4) return;

    try {
      const result = await socket.groupParticipantsUpdate(from, [target], 'remove');
      const failed = Array.isArray(result) && result.find(item =>
        isSameParticipant(item, [target]) && item?.status && ![200, 202].includes(Number(item.status))
      );
      if (failed) throw new Error(`WhatsApp rejected removal with status ${failed.status}.`);
      await changeWarningCount(JSON.stringify([from, target]), () => 0);
      await reply(ctx, 'WARNING LIMIT REACHED', [
        `@${jidNumber(target) || target.split('@')[0]} reached four warnings and was removed from the group.`
      ], { mentions: [target] });
    } catch (error) {
      console.error('[WARNING] Removal at warning limit failed:', error.message);
      await reply(ctx, 'WARNING LIMIT REACHED', [
        `@${jidNumber(target) || target.split('@')[0]} reached four warnings, but WhatsApp did not complete the removal. The count remains at four; verify bot admin permissions and try again.`
      ], { mentions: [target] });
    }
  }
};
