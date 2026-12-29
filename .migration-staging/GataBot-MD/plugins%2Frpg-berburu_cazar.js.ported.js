'use strict';

const { redDragon } = require('../lib/response-style');

const COOLDOWN_MS = 45 * 60 * 1000;
const STATE_KEY = 'rpgHunt';
const ANIMALS = [
  { key: 'bulls', label: 'Bulls', emoji: '🐂' },
  { key: 'tigers', label: 'Tigers', emoji: '🐅' },
  { key: 'elephants', label: 'Elephants', emoji: '🐘' },
  { key: 'goats', label: 'Goats', emoji: '🐐' },
  { key: 'pandas', label: 'Pandas', emoji: '🐼' },
  { key: 'crocodiles', label: 'Crocodiles', emoji: '🐊' },
  { key: 'buffalo', label: 'Buffalo', emoji: '🐃' },
  { key: 'cattle', label: 'Cattle', emoji: '🐄' },
  { key: 'monkeys', label: 'Monkeys', emoji: '🐒' },
  { key: 'wildBoars', label: 'Wild boars', emoji: '🐗' },
  { key: 'pigs', label: 'Pigs', emoji: '🐖' },
  { key: 'chickens', label: 'Chickens', emoji: '🐓' }
];

// Prevent overlapping hunts by the same player from spending one cooldown twice.
const pendingByPlayer = new Map();

function withPlayerLock(key, operation) {
  const previous = pendingByPlayer.get(key) || Promise.resolve();
  const current = previous.catch(() => {}).then(operation);
  pendingByPlayer.set(key, current);
  return current.finally(() => {
    if (pendingByPlayer.get(key) === current) pendingByPlayer.delete(key);
  });
}

function formatDuration(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map(value => String(value).padStart(2, '0')).join(':');
}

function normalizeInventory(value) {
  const inventory = {};
  for (const animal of ANIMALS) {
    const count = Number(value?.[animal.key]);
    inventory[animal.key] = Number.isFinite(count) && count >= 0 ? Math.floor(count) : 0;
  }
  return inventory;
}

module.exports = {
  commands: ['hunt', 'berburu', 'caza', 'cazar'],

  async run(ctx) {
    const { socket, from, msg, sender, senderNumber, footer } = ctx;
    const playerId = String(sender || senderNumber || '').trim();
    if (!playerId) {
      await socket.sendMessage(from, {
        text: redDragon('HUNT', ['Your player identity is unavailable, so your inventory cannot be saved.'], footer)
      }, { quoted: msg });
      return;
    }

    if (typeof ctx.getUserConfig !== 'function' || typeof ctx.setUserConfig !== 'function') {
      await socket.sendMessage(from, {
        text: redDragon('HUNT', ['Persistent game storage is unavailable. Please try again later.'], footer)
      }, { quoted: msg });
      return;
    }

    await withPlayerLock(`${ctx.sessionNumber || ''}:${playerId}`, async () => {
      const config = await ctx.getUserConfig() || {};
      const gameState = config[STATE_KEY] && typeof config[STATE_KEY] === 'object' ? config[STATE_KEY] : {};
      const players = gameState.players && typeof gameState.players === 'object' ? gameState.players : {};
      const prior = players[playerId] && typeof players[playerId] === 'object' ? players[playerId] : {};
      const now = Date.now();
      const lastHuntAt = Number(prior.lastHuntAt) || 0;
      const remaining = COOLDOWN_MS - (now - lastHuntAt);

      if (lastHuntAt > 0 && remaining > 0) {
        await socket.sendMessage(from, {
          text: redDragon('HUNT COOLDOWN', [
            `Please wait ${formatDuration(remaining)} before hunting again.`,
            'Your inventory has not changed.'
          ], footer)
        }, { quoted: msg });
        return;
      }

      const inventory = normalizeInventory(prior.inventory);
      const gains = ANIMALS.map(animal => ({
        ...animal,
        amount: Math.floor(Math.random() * 5)
      }));
      for (const gain of gains) inventory[gain.key] += gain.amount;

      players[playerId] = { lastHuntAt: now, inventory };
      await ctx.setUserConfig({ ...config, [STATE_KEY]: { players } });

      const lines = [
        'Your hunt is complete. This round yielded:',
        ...gains.map(gain => `${gain.emoji} ${gain.label}: +${gain.amount} (total: ${inventory[gain.key]})`),
        `Next hunt available in ${formatDuration(COOLDOWN_MS)}.`
      ];
      await socket.sendMessage(from, {
        text: redDragon('HUNT RESULTS', lines, footer)
      }, { quoted: msg });
    });
  }
};
