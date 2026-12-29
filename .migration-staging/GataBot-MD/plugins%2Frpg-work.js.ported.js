'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const localStore = require('../local-store');
const { redDragon } = require('../lib/response-style');

const STORE_PATH = path.join(localStore.DATA_DIR, 'work-rewards.json');
const COOLDOWN_MS = 10 * 60 * 1000;
const MAX_PLAYERS = 10000;
const MAX_REWARD_XP = 2999;
let pendingWrite = Promise.resolve();

const WORK_SCENARIOS = [
  'You worked as a cookie cutter and earned',
  'You watched over the group while the admins were away and earned',
  'You worked for a private military company and earned',
  'You organised a wine-tasting event and earned',
  'You moderated the group while GataDios was away and received',
  'You were walking down the street when you came across',
  'You helped with the group while the admins were away and received',
  'You were kidnapped and taken to an underground coliseum, where you fought monsters alongside strangers. You won',
  'You cleaned a chimney and found',
  'You made video games for a living and earned',
  'Why is this command called work? You did nothing work-related, but still earned',
  'You worked overtime at the office and earned',
  'You worked as a bride kidnapper and earned',
  'Someone performed a play, and you were paid just for watching',
  'You bought and sold some goods and earned',
  'You worked as a cook at Grandma’s restaurant and earned',
  'You worked for ten minutes at a local Pizza Hut and earned',
  'You wrote fortune-cookie messages and earned',
  'You helped someone struggling to load a box into their car. They kindly gave you',
  'You made video games for a living and earned',
  'You won a spicy-chili eating contest. Your prize was',
  'You worked all day at the company and earned',
  'You helped moderate GataDios’s group and earned',
  'You designed a logo for FG and earned',
  'You moderated the group while GataDios was away and received',
  'You did your best at a print shop that was hiring and earned a well-deserved',
  'You trimmed hedges for FG98 and earned',
  'Demand for mobile games rose, so you made a new game full of microtransactions and earned',
  'You worked as the voice actor for SpongeBob and managed to earn',
  'You worked on a farm and earned',
  'You built sandcastles and earned',
  'You did some work and earned',
  'You worked as a street artist and earned',
  'You volunteered for a good cause and received'
];

function pickRandom(values) {
  return values[Math.floor(Math.random() * values.length)];
}

function formatWait(milliseconds) {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}m ${seconds}s`;
}

async function readLedger() {
  try {
    const parsed = JSON.parse(await fs.readFile(STORE_PATH, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) ||
        !parsed.players || typeof parsed.players !== 'object' || Array.isArray(parsed.players)) {
      throw new Error('Invalid work rewards ledger format');
    }
    return { players: parsed.players };
  } catch (error) {
    if (error.code === 'ENOENT') return { players: {} };
    throw error;
  }
}

function playerIdFromMessage(msg) {
  return String(msg?.sender || msg?.key?.participant || msg?.key?.remoteJid || '').trim();
}

async function claimWork(playerId) {
  const operation = pendingWrite.catch(() => {}).then(async () => {
    const ledger = await readLedger();
    const playerKey = crypto.createHash('sha256').update(playerId).digest('hex');
    const previous = ledger.players[playerKey] || {};
    const lastWorkAt = Number.isFinite(previous.lastWorkAt) ? previous.lastWorkAt : 0;
    const now = Date.now();
    const remaining = COOLDOWN_MS - (now - lastWorkAt);

    if (remaining > 0) return { claimed: false, remaining };

    const earnedXp = Math.floor(Math.random() * (MAX_REWARD_XP + 1));
    const totalXp = Math.max(0, Number(previous.totalXp) || 0) + earnedXp;
    ledger.players[playerKey] = { lastWorkAt: now, totalXp };

    const keys = Object.keys(ledger.players);
    if (keys.length > MAX_PLAYERS) {
      keys.sort((left, right) =>
        (Number(ledger.players[left]?.lastWorkAt) || 0) -
        (Number(ledger.players[right]?.lastWorkAt) || 0)
      );
      for (const key of keys.slice(0, keys.length - MAX_PLAYERS)) delete ledger.players[key];
    }

    await fs.mkdir(localStore.DATA_DIR, { recursive: true });
    const temporaryPath = `${STORE_PATH}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(temporaryPath, `${JSON.stringify(ledger, null, 2)}\n`, { mode: 0o600 });
    await fs.rename(temporaryPath, STORE_PATH);
    return { claimed: true, earnedXp, totalXp };
  });

  pendingWrite = operation;
  return operation;
}

module.exports = {
  commands: ['work', 'trabajar'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    const playerId = playerIdFromMessage(msg);
    if (!playerId) {
      await socket.sendMessage(from, {
        text: redDragon('WORK', ['Your account could not be identified. Please try again.'], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const result = await claimWork(playerId);
      if (!result.claimed) {
        await socket.sendMessage(from, {
          text: redDragon('WORK', [
            'You have already worked recently.',
            `You can work again in ${formatWait(result.remaining)}.`
          ], footer)
        }, { quoted: msg });
        return;
      }

      await socket.sendMessage(from, {
        text: redDragon('WORK', [
          `${pickRandom(WORK_SCENARIOS)} ${result.earnedXp} XP.`,
          `XP earned in this work ledger: ${result.totalXp.toLocaleString('en-ZA')}.`,
          'You can work again in 10 minutes.'
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('Work rewards ledger failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('WORK', ['Your work reward could not be recorded right now. Please try again later.'], footer)
      }, { quoted: msg });
    }
  }
};
