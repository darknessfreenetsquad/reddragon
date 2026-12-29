'use strict';

const { redDragon } = require('../lib/response-style');

const COOLDOWN_MS = 25 * 60 * 1000;
const HEALTH_REGEN_MS = 60 * 1000;
const MAX_STATES = 5000;
const states = new Map();

const destinations = [
  { name: 'Argentina', capital: 'Buenos Aires', code: 'AR', latitude: -34.60, longitude: -58.38 },
  { name: 'Australia', capital: 'Canberra', code: 'AU', latitude: -35.28, longitude: 149.13 },
  { name: 'Brazil', capital: 'Brasilia', code: 'BR', latitude: -15.79, longitude: -47.88 },
  { name: 'Canada', capital: 'Ottawa', code: 'CA', latitude: 45.42, longitude: -75.70 },
  { name: 'Chile', capital: 'Santiago', code: 'CL', latitude: -33.45, longitude: -70.67 },
  { name: 'Egypt', capital: 'Cairo', code: 'EG', latitude: 30.04, longitude: 31.24 },
  { name: 'France', capital: 'Paris', code: 'FR', latitude: 48.86, longitude: 2.35 },
  { name: 'Germany', capital: 'Berlin', code: 'DE', latitude: 52.52, longitude: 13.41 },
  { name: 'India', capital: 'New Delhi', code: 'IN', latitude: 28.61, longitude: 77.21 },
  { name: 'Indonesia', capital: 'Jakarta', code: 'ID', latitude: -6.21, longitude: 106.85 },
  { name: 'Japan', capital: 'Tokyo', code: 'JP', latitude: 35.68, longitude: 139.69 },
  { name: 'Kenya', capital: 'Nairobi', code: 'KE', latitude: -1.29, longitude: 36.82 },
  { name: 'Mexico', capital: 'Mexico City', code: 'MX', latitude: 19.43, longitude: -99.13 },
  { name: 'Morocco', capital: 'Rabat', code: 'MA', latitude: 34.02, longitude: -6.84 },
  { name: 'New Zealand', capital: 'Wellington', code: 'NZ', latitude: -41.29, longitude: 174.78 },
  { name: 'Nigeria', capital: 'Abuja', code: 'NG', latitude: 9.08, longitude: 7.40 },
  { name: 'Norway', capital: 'Oslo', code: 'NO', latitude: 59.91, longitude: 10.75 },
  { name: 'South Africa', capital: 'Pretoria', code: 'ZA', latitude: -25.75, longitude: 28.19 },
  { name: 'Spain', capital: 'Madrid', code: 'ES', latitude: 40.42, longitude: -3.70 },
  { name: 'United States', capital: 'Washington, D.C.', code: 'US', latitude: 38.90, longitude: -77.04 }
];

const rewardRanges = {
  money: [100, 400],
  exp: [75, 300],
  trash: [0, 150],
  potion: [0, 3],
  rock: [0, 2],
  wood: [0, 3],
  string: [0, 2]
};

const rareItems = [
  ['common', 0.30], ['uncommon', 0.12], ['mythic', 0.035], ['legendary', 0.01],
  ['cat', 0.025], ['dog', 0.025], ['dragon', 0.008], ['emerald', 0.025],
  ['fox', 0.02], ['iron', 0.06], ['gold', 0.025], ['diamond', 0.008]
];

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function getState(key) {
  let state = states.get(key);
  if (!state) {
    if (states.size >= MAX_STATES) states.delete(states.keys().next().value);
    state = {
      health: 100,
      lastAdventureAt: 0,
      healthUpdatedAt: Date.now(),
      inventory: Object.create(null)
    };
    states.set(key, state);
  } else {
    // Regenerate health over time; a full cooldown is enough to recover from one trip.
    const now = Date.now();
    const recovered = Math.floor((now - state.healthUpdatedAt) / HEALTH_REGEN_MS);
    if (recovered > 0) {
      state.health = Math.min(100, state.health + recovered);
      state.healthUpdatedAt += recovered * HEALTH_REGEN_MS;
    }
    states.delete(key);
    states.set(key, state);
  }
  return state;
}

function formatDuration(milliseconds) {
  const totalSeconds = Math.max(1, Math.ceil(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes ? `${minutes}m ${seconds}s` : `${seconds}s`;
}

module.exports = {
  commands: ['adventure', 'adv', 'aventura', 'aventurar'],

  async run(ctx) {
    const { socket, from, msg, prefix = '.', footer } = ctx;
    const senderId = ctx.sender || ctx.senderNumber;
    if (!senderId) {
      await socket.sendMessage(from, {
        text: redDragon('ADVENTURE', ['Your account could not be identified, so no game progress was changed.'], footer)
      }, { quoted: msg });
      return;
    }

    const sessionId = ctx.sessionNumber || socket.user?.id || 'default-session';
    const stateKey = `${sessionId}:${senderId}`;
    const state = getState(stateKey);
    const now = Date.now();

    if (state.lastAdventureAt && now - state.lastAdventureAt < COOLDOWN_MS) {
      const remaining = COOLDOWN_MS - (now - state.lastAdventureAt);
      await socket.sendMessage(from, {
        text: redDragon('ADVENTURE COOLDOWN', [
          'You have already completed an adventure recently.',
          `Try again in ${formatDuration(remaining)}.`,
          `Your current health: ${state.health}/100`
        ], footer)
      }, { quoted: msg });
      return;
    }

    if (state.health < 80) {
      const recoveryTime = (80 - state.health) * HEALTH_REGEN_MS;
      await socket.sendMessage(from, {
        text: redDragon('LOW HEALTH', [
          'Your health is below 80. Rest until it recovers before starting another adventure.',
          `Estimated recovery time: ${formatDuration(recoveryTime)}.`,
          `Current health: ${state.health}/100`
        ], footer)
      }, { quoted: msg });
      return;
    }

    const destination = destinations[randomInt(0, destinations.length - 1)];
    const rewards = Object.create(null);
    const lost = Object.create(null);

    for (const [item, [min, max]] of Object.entries(rewardRanges)) {
      rewards[item] = randomInt(min, max);
    }
    for (const [item, chance] of rareItems) {
      if (Math.random() < chance) rewards[item] = (rewards[item] || 0) + 1;
    }

    // A small chance of losing a few common supplies represents the journey's risk.
    if (Math.random() < 0.20) {
      const item = ['trash', 'rock', 'wood', 'string'][randomInt(0, 3)];
      const amount = Math.min(state.inventory[item] || 0, randomInt(1, 3));
      if (amount > 0) {
        state.inventory[item] -= amount;
        lost[item] = amount;
      }
    }

    const damage = randomInt(5, 20);
    state.health = Math.max(0, state.health - damage);
    state.healthUpdatedAt = now;
    state.lastAdventureAt = now;

    for (const [item, amount] of Object.entries(rewards)) {
      if (!amount) continue;
      state.inventory[item] = (state.inventory[item] || 0) + amount;
    }

    const lines = [
      `Destination: ${destination.name} (${destination.code})`,
      `Capital: ${destination.capital}`,
      `Coordinates: ${destination.latitude.toFixed(2)}, ${destination.longitude.toFixed(2)}`,
      '',
      'Adventure complete. Rewards:'
    ];
    for (const [item, amount] of Object.entries(rewards)) {
      if (amount) lines.push(`+ ${item}: ${amount}`);
    }
    if (Object.keys(lost).length) {
      for (const [item, amount] of Object.entries(lost)) lines.push(`- ${item}: ${amount} lost along the way`);
    } else {
      lines.push('No supplies were lost.');
    }
    lines.push(`Health: ${state.health}/100 (-${damage})`);
    lines.push(`Next adventure available in ${formatDuration(COOLDOWN_MS)}.`);
    lines.push('Progress is held in memory for this bot session.');

    await socket.sendMessage(from, {
      text: redDragon('ADVENTURE', lines, footer)
    }, { quoted: msg });
  }
};
