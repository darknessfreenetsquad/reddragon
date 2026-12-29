'use strict';

const { redDragon } = require('../lib/response-style');

const COOLDOWN_MS = 2 * 60 * 60 * 1000;
const STATE_KEY = 'rpgDailyRewards';
const pendingByPlayer = new Map();

const REWARDS = {
  experience: { label: 'Experience', regular: [500, 600, 700, 800, 900, 999, 1000, 1300, 1500, 1800], premium: [1000, 1500, 1800, 2100, 2500, 2900, 3300, 3600, 4000, 4500] },
  money: { label: 'Money', regular: [300, 500, 700, 900, 500, 800, 900, 1100, 1350, 1500], premium: [800, 1300, 1600, 1900, 2200, 2500, 2700, 3000, 3300, 3500] },
  potion: { label: 'Potions', regular: [1, 2, 3, 4, 5], premium: [2, 4, 6, 9, 12] },
  tiketcoin: { label: 'Ticket coins', regular: [1, 0, 0, 2, 0], premium: [2, 1, 1, 3, 4] },
  eleksirb: { label: 'Blue elixirs', regular: [1, 1, 1, 3, 1, 2, 2, 1, 5, 8], premium: [3, 3, 5, 3, 8, 3, 4, 4, 10, 7] },
  umpan: { label: 'Bait', regular: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100], premium: [30, 60, 90, 120, 150, 180, 210, 240, 270, 300] }
};

function withPlayerLock(key, operation) {
  const previous = pendingByPlayer.get(key) || Promise.resolve();
  const current = previous.catch(() => {}).then(operation);
  pendingByPlayer.set(key, current);
  return current.finally(() => {
    if (pendingByPlayer.get(key) === current) pendingByPlayer.delete(key);
  });
}

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function positiveInteger(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? number : 0;
}

function formatDuration(duration) {
  const totalMinutes = Math.max(0, Math.ceil(duration / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m`;
}

module.exports = {
  commands: ['daily', 'reclamar', 'reclamo', 'regalo', 'claim'],

  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    const sender = String(
      ctx.sender ||
      ctx.senderNumber ||
      msg?.key?.participant ||
      (String(from || '').endsWith('@s.whatsapp.net') ? from : '')
    ).trim();

    if (!sender) {
      await socket.sendMessage(from, {
        text: redDragon('DAILY REWARD', ['Your player identity is unavailable, so this reward cannot be saved.'], footer)
      }, { quoted: msg });
      return;
    }

    if (typeof ctx.getUserConfig !== 'function' || typeof ctx.setUserConfig !== 'function') {
      await socket.sendMessage(from, {
        text: redDragon('DAILY REWARD', ['Persistent game storage is unavailable. Please try again later.'], footer)
      }, { quoted: msg });
      return;
    }

    const lockKey = `${ctx.sessionNumber || ''}:${sender}`;
    await withPlayerLock(lockKey, async () => {
      const config = await ctx.getUserConfig() || {};
      const gameState = config[STATE_KEY] && typeof config[STATE_KEY] === 'object' ? config[STATE_KEY] : {};
      const players = gameState.players && typeof gameState.players === 'object' ? { ...gameState.players } : {};
      const prior = players[sender] && typeof players[sender] === 'object' ? players[sender] : {};
      const now = Date.now();
      const lastClaimAt = positiveInteger(prior.lastClaimAt);
      const elapsed = Math.max(0, now - lastClaimAt);
      const remaining = COOLDOWN_MS - elapsed;

      if (lastClaimAt > 0 && remaining > 0) {
        await socket.sendMessage(from, {
          text: redDragon('DAILY REWARD COOLDOWN', [
            `You have already claimed this reward. Come back in ${formatDuration(remaining)}.`,
            'Your balances have not changed.'
          ], footer)
        }, { quoted: msg });
        return;
      }

      const premium = ctx.isPremium === true || ctx.premium === true;
      const balance = {};
      const reward = {};
      for (const [key, definition] of Object.entries(REWARDS)) {
        balance[key] = positiveInteger(prior.balance?.[key]);
        reward[key] = pickRandom(premium ? definition.premium : definition.regular);
        balance[key] += reward[key];
      }

      players[sender] = { lastClaimAt: now, balance };
      await ctx.setUserConfig({ ...config, [STATE_KEY]: { players } });

      const lines = [
        `${premium ? 'Premium' : 'Standard'} reward claimed.`,
        ...Object.entries(REWARDS).map(([key, definition]) =>
          `+${reward[key]} ${definition.label} (total: ${balance[key]})`
        ),
        `Next claim available in ${formatDuration(COOLDOWN_MS)}.`
      ];
      await socket.sendMessage(from, {
        text: redDragon('DAILY REWARD', lines, footer)
      }, { quoted: msg });
    });
  }
};
