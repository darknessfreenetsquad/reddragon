'use strict';

const { redDragon } = require('../../lib/response-style');

const COOLDOWN_MS = 60 * 60 * 1000;
const PLAYER_LIMIT = 500;
const PLAYER_STORE_KEY = 'rpgFishingUsers';
const FISHING_SPOTS = [
  { name: 'Singapore Marina Pool', level: 2, rod: 1, hook: 1, bait: 1, stamina: 9, staminaCost: 2, fishMax: 10, baitMax: 1, cooldown: 'easy' },
  { name: 'Lake Tanganyika', level: 4, rod: 2, hook: 2, bait: 40, stamina: 19, staminaCost: 4, fishMax: 20, baitMax: 20, cooldown: 'easy' },
  { name: 'Lake Baikal', level: 5, rod: 3, hook: 3, bait: 80, stamina: 39, staminaCost: 6, fishMax: 30, baitMax: 40, cooldown: 'normal' },
  { name: 'Caspian Sea', level: 7, rod: 4, hook: 4, bait: 150, stamina: 59, staminaCost: 8, fishMax: 40, baitMax: 75, cooldown: 'hard' },
  { name: 'Pacific Ocean', level: 10, rod: 5, hook: 5, bait: 200, stamina: 90, staminaCost: 10, fishMax: 100, baitMax: 100, cooldown: 'extreme' }
];
const BASIC_FISH = [
  ['Fish', 'ikan'], ['Catfish', 'lele'], ['Tilapia', 'nila'], ['Pomfret', 'bawal'],
  ['Pufferfish', 'buntal'], ['Shrimp', 'udang'], ['Whale', 'paus'], ['Crab', 'kepiting']
];
const ADVANCED_FISH = [
  ['Whale', 'paus'], ['Crab', 'kepiting'], ['Octopus', 'gurita'], ['Squid', 'cumi'],
  ['Pufferfish', 'buntal'], ['Dory', 'dory'], ['Dolphin', 'lumba'], ['Lobster', 'lobster'],
  ['Shark', 'hiu'], ['Shrimp', 'udang'], ['Fish', 'ikan'], ['Orca', 'orca']
];
const COUNTERS = [
  'ikan', 'lele', 'nila', 'bawal', 'buntal', 'udang', 'paus', 'kepiting', 'gurita',
  'cumi', 'dory', 'lumba', 'lobster', 'hiu', 'orca', 'psepick', 'psenjata', 'tiketcoin'
];
const playerLocks = new Map();

function randomInt(maxExclusive) {
  return Math.floor(Math.random() * maxExclusive);
}

function normalizePlayer(raw) {
  const player = raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...raw } : {};
  for (const field of ['level', 'stamina', 'umpan', 'pancing', 'pancingan', ...COUNTERS]) {
    const value = Number(player[field]);
    player[field] = Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
  }
  if (!player.lastFishing || typeof player.lastFishing !== 'object' || Array.isArray(player.lastFishing)) {
    player.lastFishing = {};
  }
  for (const spot of ['easy', 'normal', 'hard', 'extreme']) {
    const value = Number(player.lastFishing[spot]);
    player.lastFishing[spot] = Number.isFinite(value) && value >= 0 ? value : 0;
  }
  player.lastSeenAt = Number.isFinite(Number(player.lastSeenAt)) ? Number(player.lastSeenAt) : 0;
  return player;
}

async function withPlayerLock(key, operation) {
  const previous = playerLocks.get(key) || Promise.resolve();
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  const tail = previous.catch(() => {}).then(() => hold);
  playerLocks.set(key, tail);
  await previous.catch(() => {});
  try {
    return await operation();
  } finally {
    release();
    if (playerLocks.get(key) === tail) playerLocks.delete(key);
  }
}

function cooldownText(milliseconds) {
  const seconds = Math.max(1, Math.ceil(milliseconds / 1000));
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return minutes ? `${minutes}m ${remainingSeconds}s` : `${remainingSeconds}s`;
}

function sendText(ctx, title, lines) {
  const text = redDragon(title, lines, ctx.footer || '');
  return ctx.socket.sendMessage(ctx.from, { text }, { quoted: ctx.msg });
}

async function loadPlayer(ctx, playerId) {
  if (typeof ctx.getUserConfig !== 'function' || typeof ctx.setUserConfig !== 'function') {
    throw new Error('The target bot does not provide persistent user configuration callbacks.');
  }
  const config = await ctx.getUserConfig() || {};
  const users = config[PLAYER_STORE_KEY] && typeof config[PLAYER_STORE_KEY] === 'object' && !Array.isArray(config[PLAYER_STORE_KEY])
    ? { ...config[PLAYER_STORE_KEY] }
    : {};
  const player = normalizePlayer(users[playerId]);
  return { config, users, player };
}

async function savePlayer(ctx, playerId, config, users, player) {
  player.lastSeenAt = Date.now();
  users[playerId] = player;
  const playerIds = Object.keys(users);
  if (playerIds.length > PLAYER_LIMIT) {
    playerIds.sort((left, right) => (Number(users[left]?.lastSeenAt) || 0) - (Number(users[right]?.lastSeenAt) || 0));
    for (const expiredId of playerIds.slice(0, playerIds.length - PLAYER_LIMIT)) delete users[expiredId];
  }
  await ctx.setUserConfig({ ...config, [PLAYER_STORE_KEY]: users });
}

function fishingMenu(ctx, player) {
  const lines = [
    `Level: ${player.level} | Stamina: ${player.stamina}% | Bait: ${player.umpan}`,
    `Fishing rod: level ${player.pancing} | Hook: level ${player.pancingan}`,
    '',
    'Choose a fishing spot by running the command with its number:',
    ...FISHING_SPOTS.map((spot, index) =>
      `${index + 1}. ${spot.name} — level ${spot.level}, rod/hook ${spot.rod}, bait ${spot.bait}, stamina ${spot.stamina}%`
    ),
    '',
    `Example: ${ctx.prefix || '.'}pescar 1`,
    'Buy or upgrade fishing gear and supplies with your bot’s existing .buy command.'
  ];
  return sendText(ctx, 'FISHING', lines);
}

async function fishAtSpot(ctx, playerId, selectedSpot) {
  return withPlayerLock(playerId, async () => {
    let loaded;
    try {
      loaded = await loadPlayer(ctx, playerId);
    } catch (error) {
      await sendText(ctx, 'FISHING UNAVAILABLE', ['Player progress cannot be saved because persistent configuration callbacks are unavailable.']);
      return;
    }

    const { config, users, player } = loaded;
    const spot = FISHING_SPOTS[selectedSpot];
    const now = Date.now();
    const remaining = player.lastFishing[spot.cooldown] + COOLDOWN_MS - now;
    if (remaining > 0) {
      await sendText(ctx, 'REST BETWEEN FISHING TRIPS', [
        `You can fish at this level again in ${cooldownText(remaining)}.`,
        'Cooldowns are shared by the first two spots, as in the source game.'
      ]);
      return;
    }
    if (player.level < spot.level) {
      await sendText(ctx, 'LEVEL REQUIRED', [`You need level ${spot.level} to fish at ${spot.name}.`, `Your current level: ${player.level}.`]);
      return;
    }
    if (player.stamina < spot.stamina) {
      await sendText(ctx, 'NOT ENOUGH STAMINA', [`This trip requires at least ${spot.stamina}% stamina.`, `Your current stamina: ${player.stamina}%.`]);
      return;
    }
    if (player.pancing < spot.rod || player.pancingan < spot.hook) {
      await sendText(ctx, 'BETTER GEAR REQUIRED', [
        `${spot.name} requires a level ${spot.rod} fishing rod and level ${spot.hook} hook.`,
        `Your gear: rod level ${player.pancing}, hook level ${player.pancingan}.`,
        'Use the existing .buy command to upgrade your gear.'
      ]);
      return;
    }
    if (player.umpan < spot.bait) {
      await sendText(ctx, 'NOT ENOUGH BAIT', [`You need at least ${spot.bait} bait for ${spot.name}.`, `Your current bait: ${player.umpan}.`]);
      return;
    }

    const advanced = selectedSpot > 0;
    const fishTable = advanced ? ADVANCED_FISH : BASIC_FISH;
    const catches = fishTable.map(([name, field]) => ({ name, field, amount: randomInt(spot.fishMax) }));
    const baitUsed = advanced ? randomInt(spot.baitMax) : 1;
    for (const catchItem of catches) player[catchItem.field] += catchItem.amount;
    player.umpan -= baitUsed;
    player.stamina -= spot.staminaCost;
    player.lastFishing[spot.cooldown] = now;

    const bonuses = [];
    if (!advanced && randomInt(2) === 0) {
      player.psepick += 1;
      bonuses.push('Common outfit: +1');
    }
    if (!advanced && randomInt(4) === 0) {
      player.psenjata += 1;
      bonuses.push('Epic outfit: +1');
    }
    if (advanced) {
      player.tiketcoin += 1;
      bonuses.push('Fishing token: +1');
    }

    await savePlayer(ctx, playerId, config, users, player);
    const lines = [
      `Spot: ${spot.name}`,
      ...catches.map(item => `${item.name}: +${item.amount}`),
      `Bait used: ${baitUsed} | Bait remaining: ${player.umpan}`,
      `Stamina used: ${spot.staminaCost}% | Stamina remaining: ${player.stamina}%`,
      ...(bonuses.length ? ['', `Bonus: ${bonuses.join(' | ')}`] : [])
    ];
    await sendText(ctx, 'FISHING RESULTS', lines);
  });
}

module.exports = {
  commands: ['fishing', 'mancing', 'pescar'],
  async run(ctx) {
    const playerId = String(ctx.sender || ctx.msg?.key?.participant || ctx.msg?.key?.remoteJid || '').trim();
    if (!playerId) {
      await sendText(ctx, 'FISHING UNAVAILABLE', ['Could not identify the player for this fishing trip.']);
      return;
    }
    const selected = Number.parseInt(ctx.args?.[0], 10);
    if (!ctx.args?.[0] || !Number.isInteger(selected) || selected < 1 || selected > FISHING_SPOTS.length) {
      try {
        const { player } = await loadPlayer(ctx, playerId);
        await fishingMenu(ctx, player);
      } catch (_) {
        await sendText(ctx, 'FISHING UNAVAILABLE', ['Player progress cannot be loaded because persistent configuration callbacks are unavailable.']);
      }
      return;
    }
    await fishAtSpot(ctx, playerId, selected - 1);
  }
};
