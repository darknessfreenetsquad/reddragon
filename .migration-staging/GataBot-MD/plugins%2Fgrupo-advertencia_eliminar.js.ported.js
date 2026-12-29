'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

const projectRoot = path.basename(path.dirname(__dirname)) === '.migration-staging'
  ? path.resolve(__dirname, '..', '..')
  : path.resolve(__dirname, '..');
const { redDragon } = require(path.join(projectRoot, 'lib', 'response-style'));
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(projectRoot, 'data'));
const WARNINGS_FILE = path.join(DATA_DIR, 'group-warnings.json');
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

function matchesTarget(participant, candidates) {
  const candidateIds = new Set(candidates.map(value => String(value || '').toLowerCase()).filter(Boolean));
  const candidateNumbers = new Set(candidates.map(jidNumber).filter(number => number.length >= 8));
  return participantValues(participant).some(value => {
    const normalized = String(value).toLowerCase();
    const number = jidNumber(normalized);
    return candidateIds.has(normalized) || (number.length >= 8 && candidateNumbers.has(number));
  });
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

async function decrementWarningCount(recordKey) {
  const operation = writeQueue.catch(() => {}).then(async () => {
    const state = await readWarningState();
    const currentValue = state.counts[recordKey];
    const current = Number.isInteger(currentValue) ? Math.max(0, Math.min(4, currentValue)) : 0;
    const next = Math.max(0, current - 1);

    if (current === 0) return { previous: 0, next: 0 };

    state.counts[recordKey] = next;
    await fs.mkdir(DATA_DIR, { recursive: true });
    const temporary = `${WARNINGS_FILE}.${process.pid}.tmp`;
    await fs.writeFile(temporary, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
    await fs.rename(temporary, WARNINGS_FILE);
    return { previous: current, next };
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
  // The unnumbered warning aliases belong to the staged warning-issuer plugin.
  commands: ['deladvertir', 'deleteadvertir', 'eliminaradvertir', 'quitar', 'delwarn2'],

  async run(ctx) {
    const { socket, from, msg, args = [], isGroup, isOwner } = ctx;

    if (!isGroup || !String(from || '').endsWith('@g.us')) {
      await reply(ctx, 'REMOVE WARNING', ['Run this command inside a WhatsApp group.']);
      return;
    }

    if (!isOwner && !ctx.isGroupAdmin) {
      await reply(ctx, 'REMOVE WARNING', ['Only a group admin or the bot owner can remove a warning.']);
      return;
    }

    const participants = ctx.groupMetadata?.participants;
    if (!Array.isArray(participants)) {
      await reply(ctx, 'REMOVE WARNING', ['Group membership could not be verified. Try again shortly.']);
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
      await reply(ctx, 'REMOVE WARNING', [
        `Usage: ${ctx.prefix || '.'}delwarn2 @member`,
        'Mention a participant, reply to their message, or provide their phone number.'
      ]);
      return;
    }

    const participant = participants.find(entry => matchesTarget(entry, candidates));
    const target = participant?.id || participant?.jid || participant?.phoneNumber || null;
    if (!target) {
      await reply(ctx, 'REMOVE WARNING', ['The selected target is not a current group participant.']);
      return;
    }

    let result;
    try {
      // Match the group-scoped key used by the companion warning-issuer plugin.
      result = await decrementWarningCount(JSON.stringify([from, target]));
    } catch (error) {
      console.error('[REMOVE WARNING] Could not update warning storage:', error.message);
      await reply(ctx, 'REMOVE WARNING', ['The warning count could not be updated because local storage is unavailable.']);
      return;
    }

    const displayName = `@${jidNumber(target) || target.split('@')[0]}`;
    if (result.previous === 0) {
      await reply(ctx, 'REMOVE WARNING', [`${displayName} has no recorded warnings to remove.`], { mentions: [target] });
      return;
    }

    await reply(ctx, 'REMOVE WARNING', [
      `Removed one warning from ${displayName}.`,
      `Warnings: ${result.previous}/4 → ${result.next}/4`
    ], { mentions: [target] });
  }
};
