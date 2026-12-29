'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const localStore = require('../local-store');
const { redDragon } = require('../lib/response-style');

const STORE_PATH = path.join(localStore.DATA_DIR, 'hourly-rewards.json');
const COOLDOWN_MS = 60 * 60 * 1000;
const MAX_PLAYERS = 10000;
let pendingWrite = Promise.resolve();

function pickRandom(values) {
  return values[Math.floor(Math.random() * values.length)];
}

function formatWait(milliseconds) {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const parts = [];
  if (hours) parts.push(`${hours}h`);
  if (minutes) parts.push(`${minutes}m`);
  if (seconds || parts.length === 0) parts.push(`${seconds}s`);
  return parts.join(' ');
}

async function readLedger() {
  try {
    const parsed = JSON.parse(await fs.readFile(STORE_PATH, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) ||
        !parsed.players || typeof parsed.players !== 'object' || Array.isArray(parsed.players)) {
      throw new Error('Invalid hourly rewards ledger format');
    }
    return { players: parsed.players };
  } catch (error) {
    if (error.code === 'ENOENT') return { players: {} };
    throw error;
  }
}

async function claimReward(senderId) {
  const operation = pendingWrite.catch(() => {}).then(async () => {
    const ledger = await readLedger();
    const playerKey = crypto.createHash('sha256').update(senderId).digest('hex');
    const previous = ledger.players[playerKey] || {};
    const lastClaimAt = Number.isFinite(previous.lastClaimAt) ? previous.lastClaimAt : 0;
    const now = Date.now();
    const remaining = COOLDOWN_MS - (now - lastClaimAt);

    if (remaining > 0) return { claimed: false, remaining };

    // These base reward tables match the source plugin's non-premium track.
    const rewards = {
      bottle: pickRandom([1, 1, 2, 3, 3, 0, 0]),
      stone: pickRandom([2, 2, 1, 1, 1, 1, 3]),
      common: pickRandom([1, 0, 0, 2, 0, 1, 1, 1])
    };
    const inventory = {
      bottle: Math.max(0, Number(previous.inventory?.bottle) || 0) + rewards.bottle,
      stone: Math.max(0, Number(previous.inventory?.stone) || 0) + rewards.stone,
      common: Math.max(0, Number(previous.inventory?.common) || 0) + rewards.common
    };

    ledger.players[playerKey] = { lastClaimAt: now, inventory };
    const keys = Object.keys(ledger.players);
    if (keys.length > MAX_PLAYERS) {
      keys.sort((left, right) =>
        (Number(ledger.players[left]?.lastClaimAt) || 0) -
        (Number(ledger.players[right]?.lastClaimAt) || 0)
      );
      for (const key of keys.slice(0, keys.length - MAX_PLAYERS)) delete ledger.players[key];
    }

    await fs.mkdir(localStore.DATA_DIR, { recursive: true });
    const temporaryPath = `${STORE_PATH}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(temporaryPath, `${JSON.stringify(ledger, null, 2)}\n`, { mode: 0o600 });
    await fs.rename(temporaryPath, STORE_PATH);
    return { claimed: true, rewards, inventory };
  });

  pendingWrite = operation;
  return operation;
}

module.exports = {
  commands: ['hourly', 'entega', 'cadahora', 'recibirentrega'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    const senderId = String(ctx.sender || ctx.senderNumber || msg?.key?.participant || '');
    if (!senderId) {
      await socket.sendMessage(from, {
        text: redDragon('HOURLY REWARD', ['Could not identify your account. Please try again.'], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const result = await claimReward(senderId);
      if (!result.claimed) {
        await socket.sendMessage(from, {
          text: redDragon('HOURLY REWARD', [
            'You have already claimed this hour’s delivery.',
            `Come back in ${formatWait(result.remaining)}.`
          ], footer)
        }, { quoted: msg });
        return;
      }

      const rewardLines = Object.entries(result.rewards)
        .filter(([, quantity]) => quantity > 0)
        .map(([item, quantity]) => `+${quantity} ${item}`);
      if (rewardLines.length === 0) rewardLines.push('No items this time. Better luck next hour.');
      rewardLines.push(
        `Inventory totals — bottles: ${result.inventory.bottle}, stones: ${result.inventory.stone}, common items: ${result.inventory.common}`,
        'Your next delivery is available in one hour.'
      );
      await socket.sendMessage(from, {
        text: redDragon('HOURLY REWARD', rewardLines, footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('Hourly reward ledger failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('HOURLY REWARD', ['The reward could not be recorded right now. Please try again later.'], footer)
      }, { quoted: msg });
    }
  }
};
