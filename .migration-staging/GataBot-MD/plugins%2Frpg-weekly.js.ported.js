'use strict';

const { redDragon } = require('../lib/response-style');

const COOLDOWN_MS = 3 * 24 * 60 * 60 * 1000;
const WALLET_KEY = 'RPG_SHOP_USERS';
const REWARDS = {
  exp: { label: 'Experience', standard: [1000, 1800, 2500, 3000, 3700, 4400, 5000, 5500, 6000, 6500], premium: [3000, 4500, 6600, 8500, 9999, 10500, 11600, 12650, 13479, 15000] },
  diamond: { label: 'Diamonds', standard: [3, 5, 8, 9, 11, 13, 16, 18, 19, 20], premium: [8, 14, 18, 22, 27, 29, 33, 36, 38, 40] },
  kyubi: { label: 'Kyubi', standard: [5, 8, 15, 16, 25, 28, 30], premium: [12, 19, 25, 34, 44, 50] },
  sampah: { label: 'Waste', standard: [3, 3, 5, 7, 9, 14, 15], premium: [5, 8, 16, 21, 25, 30] },
  sword: { label: 'Swords', standard: [1, 1, 2, 2, 1], premium: [2, 3, 3, 5, 8] },
  uncoommon: { label: 'Uncommon boxes', standard: [2, 2, 2, 3, 3, 3, 4, 4, 4, 5], premium: [5, 5, 5, 5, 5, 7, 7, 9, 9, 10] },
  mythic: { label: 'Mythic boxes', standard: [2, 2, 2, 1, 2, 1, 1, 2, 1, 3], premium: [2, 2, 3, 3, 3, 3, 4, 4, 4, 3] }
};
const pendingByPlayer = new Map();

function pickRandom(values) {
  return values[Math.floor(Math.random() * values.length)];
}

function nonNegativeInteger(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? number : 0;
}

function formatWait(milliseconds) {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (minutes) parts.push(`${minutes}m`);
  if (seconds || parts.length === 0) parts.push(`${seconds}s`);
  return parts.join(' ');
}

function withPlayerLock(key, operation) {
  const previous = pendingByPlayer.get(key) || Promise.resolve();
  const current = previous.catch(() => {}).then(operation);
  pendingByPlayer.set(key, current);
  return current.finally(() => {
    if (pendingByPlayer.get(key) === current) pendingByPlayer.delete(key);
  });
}

async function sendText(ctx, title, lines) {
  await ctx.socket.sendMessage(ctx.from, {
    text: redDragon(title, lines, ctx.footer || '')
  }, { quoted: ctx.msg });
}

module.exports = {
  commands: ['weekly', 'semana', 'semanal', 'cadasemana', 'entregasemanal'],

  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    const sender = String(
      ctx.sender ||
      msg?.key?.participant ||
      (String(from || '').endsWith('@s.whatsapp.net') ? from : '')
    ).trim();

    if (!sender) {
      await sendText(ctx, 'WEEKLY REWARD', ['Your player identity is unavailable, so this reward cannot be saved.']);
      return;
    }
    if (typeof ctx.getUserConfig !== 'function' || typeof ctx.setUserConfig !== 'function') {
      await sendText(ctx, 'WEEKLY REWARD', ['Persistent game storage is unavailable. Please try again later.']);
      return;
    }

    const lockKey = `${ctx.sessionNumber || ''}:${sender}`;
    await withPlayerLock(lockKey, async () => {
      try {
        const config = await ctx.getUserConfig() || {};
        const walletUsers = config[WALLET_KEY] && typeof config[WALLET_KEY] === 'object' && !Array.isArray(config[WALLET_KEY])
          ? config[WALLET_KEY]
          : {};
        const prior = walletUsers[sender] && typeof walletUsers[sender] === 'object' && !Array.isArray(walletUsers[sender])
          ? walletUsers[sender]
          : {};
        const now = Date.now();
        const lastClaimAt = nonNegativeInteger(prior.lastWeeklyAt);
        const remaining = COOLDOWN_MS - (now - lastClaimAt);

        if (lastClaimAt > 0 && remaining > 0) {
          await sendText(ctx, 'WEEKLY REWARD COOLDOWN', [
            'You have already claimed your weekly reward.',
            `Come back in ${formatWait(remaining)}.`,
            'Your balances have not changed.'
          ]);
          return;
        }

        const premium = ctx.isPremium === true || ctx.premium === true;
        const wallet = { ...prior };
        const amounts = {};
        for (const [key, reward] of Object.entries(REWARDS)) {
          const current = nonNegativeInteger(wallet[key]);
          const amount = pickRandom(premium ? reward.premium : reward.standard);
          if (!Number.isSafeInteger(current + amount)) {
            await sendText(ctx, 'WEEKLY REWARD UNAVAILABLE', ['A resource balance is too large to update safely. No reward was saved.']);
            return;
          }
          wallet[key] = current + amount;
          amounts[key] = amount;
        }
        wallet.lastWeeklyAt = now;

        await ctx.setUserConfig({
          ...config,
          [WALLET_KEY]: { ...walletUsers, [sender]: wallet }
        });

        const lines = [
          `${premium ? 'Premium' : 'Standard'} weekly reward claimed.`,
          ...Object.entries(REWARDS).map(([key, reward]) => `+${amounts[key]} ${reward.label} (total: ${wallet[key]})`),
          `Your next weekly reward is available in ${formatWait(COOLDOWN_MS)}.`
        ];
        await socket.sendMessage(from, {
          text: redDragon('WEEKLY REWARD', lines, footer)
        }, { quoted: msg });
      } catch (error) {
        console.error('Weekly reward could not be recorded:', error.message);
        await sendText(ctx, 'WEEKLY REWARD UNAVAILABLE', ['The reward could not be recorded. Please try again later.']);
      }
    });
  }
};
