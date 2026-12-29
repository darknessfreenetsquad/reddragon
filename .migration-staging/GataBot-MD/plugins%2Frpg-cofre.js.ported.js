'use strict';

const { redDragon } = require('../lib/response-style');

const COOLDOWN_MS = 24 * 60 * 60 * 1000;
const STATE_KEY = 'rpgCoffer';
const pendingByPlayer = new Map();

function withPlayerLock(key, operation) {
  const previous = pendingByPlayer.get(key) || Promise.resolve();
  const current = previous.catch(() => {}).then(operation);
  pendingByPlayer.set(key, current);
  return current.finally(() => {
    if (pendingByPlayer.get(key) === current) pendingByPlayer.delete(key);
  });
}

function positiveInteger(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? number : 0;
}

function formatDuration(ms) {
  const totalMinutes = Math.max(0, Math.ceil(ms / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m`;
}

function randomReward(maxExclusive) {
  return Math.floor(Math.random() * maxExclusive);
}

module.exports = {
  commands: ['coffer', 'cofre', 'abrircofre', 'cofreabrir'],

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
        text: redDragon('DAILY COFFER', ['Your player identity is unavailable, so this reward cannot be saved.'], footer)
      }, { quoted: msg });
      return;
    }

    if (typeof ctx.getUserConfig !== 'function' || typeof ctx.setUserConfig !== 'function') {
      await socket.sendMessage(from, {
        text: redDragon('DAILY COFFER', ['Persistent game storage is unavailable. Please try again later.'], footer)
      }, { quoted: msg });
      return;
    }

    const lockKey = `${ctx.sessionNumber || ''}:${sender}`;
    await withPlayerLock(lockKey, async () => {
      const config = await ctx.getUserConfig() || {};
      const gameState = config[STATE_KEY] && typeof config[STATE_KEY] === 'object' ? config[STATE_KEY] : {};
      const players = gameState.players && typeof gameState.players === 'object' ? gameState.players : {};
      const prior = players[sender] && typeof players[sender] === 'object' ? players[sender] : {};
      const now = Date.now();
      const lastClaimAt = positiveInteger(prior.lastClaimAt);
      const remaining = COOLDOWN_MS - (now - lastClaimAt);

      if (lastClaimAt > 0 && remaining > 0) {
        await socket.sendMessage(from, {
          text: redDragon('COFFER COOLDOWN', [
            `You have already claimed today's coffer. Come back in ${formatDuration(remaining)}.`,
            'Your balances have not changed.'
          ], footer)
        }, { quoted: msg });
        return;
      }

      const balance = {
        diamonds: positiveInteger(prior.balance?.diamonds),
        tokens: positiveInteger(prior.balance?.tokens),
        coins: positiveInteger(prior.balance?.coins),
        experience: positiveInteger(prior.balance?.experience)
      };
      const reward = {
        diamonds: randomReward(30),
        tokens: randomReward(10),
        coins: randomReward(4000),
        experience: randomReward(5000)
      };

      for (const key of Object.keys(balance)) balance[key] += reward[key];
      players[sender] = { lastClaimAt: now, balance };
      await ctx.setUserConfig({ ...config, [STATE_KEY]: { players } });

      await socket.sendMessage(from, {
        text: redDragon('DAILY COFFER', [
          'Your coffer is open! Rewards added to your balance:',
          `💎 Diamonds: +${reward.diamonds} (total: ${balance.diamonds})`,
          `🪙 Tokens: +${reward.tokens} (total: ${balance.tokens})`,
          `🐈 Coins: +${reward.coins} (total: ${balance.coins})`,
          `⚡ Experience: +${reward.experience} (total: ${balance.experience})`,
          `Next coffer available in ${formatDuration(COOLDOWN_MS)}.`
        ], footer)
      }, { quoted: msg });
    });
  }
};
