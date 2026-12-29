'use strict';

const { redDragon } = require('../lib/response-style');

const COOLDOWN_MS = 10 * 60 * 1000;
const pendingByPlayer = new Map();

const REGULAR_REWARDS = {
  aqua: [0, 2, 3, 1, 5],
  rock: [6, 9, 0, 12, 2],
  pancingan: [1, 0, 2, 1, 0, 0, 0]
};

const PREMIUM_REWARDS = {
  aqua: [2, 4, 6, 7, 5, 9],
  rock: [13, 9, 17, 20, 25],
  pancingan: [1, 3, 4, 9, 2, 5, 8]
};

const REGULAR_COINS = [
  100, 200, 250, 300, 370, 400, 450, 480, 500, 510, 640, 680, 704,
  760, 800, 840, 880, 900, 1000, 1059, 1080, 1100, 1190, 1230, 1380,
  1399, 1290, 1300, 1340, 1350, 1590, 1400, 1450, 1700, 1800, 1900,
  2000, 0, 0, 10, 1, 99, 999, 1789, 1430
];

const PREMIUM_COINS = [
  500, 600, 700, 800, 900, 1000, 1050, 1150, 1200, 1250, 1300, 1350,
  1400, 1450, 1500, 1550, 1600, 1650, 1700, 1750, 1800, 1850, 1950,
  2000, 2100, 2200, 2300, 2400, 2500, 2600, 2700, 2800, 2900, 3000,
  3100, 3200, 3400, 3500, 3600, 3700, 3800, 3850, 3900, 3950, 4000
];

function pickRandom(values) {
  return values[Math.floor(Math.random() * values.length)];
}

function safeBalance(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : 0;
}

function formatDuration(duration) {
  const totalSeconds = Math.max(0, Math.ceil(duration / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
}

function getSender(ctx) {
  const sender = ctx.sender || ctx.senderNumber || ctx.msg?.key?.participant;
  if (sender) return String(sender);
  const remoteJid = ctx.msg?.key?.remoteJid || ctx.from;
  return String(remoteJid || '').endsWith('@s.whatsapp.net') ? String(remoteJid) : '';
}

async function withPlayerLock(playerId, operation) {
  const previous = pendingByPlayer.get(playerId) || Promise.resolve();
  const current = previous.catch(() => {}).then(operation);
  pendingByPlayer.set(playerId, current);
  try {
    return await current;
  } finally {
    if (pendingByPlayer.get(playerId) === current) pendingByPlayer.delete(playerId);
  }
}

module.exports = {
  commands: ['minar2', 'miming2', 'mine2', 'minargatacoins', 'minarcoins', 'minargata'],

  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    const sender = getSender(ctx);

    if (!sender) {
      await socket.sendMessage(from, {
        text: redDragon('GATACOINS MINING', [
          'Your player identity is unavailable, so the mining reward cannot be saved.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    const users = global.db?.data?.users;
    const user = users && users[sender];
    if (!user || typeof user !== 'object') {
      await socket.sendMessage(from, {
        text: redDragon('GATACOINS MINING', [
          'No saved RPG player profile was found. Your balances have not changed.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    await withPlayerLock(sender, async () => {
      const now = Date.now();
      const lastMinedAt = Number(user.lastcoins) || 0;
      const remaining = COOLDOWN_MS - (now - lastMinedAt);

      if (lastMinedAt > 0 && remaining > 0) {
        await socket.sendMessage(from, {
          text: redDragon('MINING COOLDOWN', [
            `You can mine again in ${formatDuration(remaining)}.`,
            'Your balances have not changed.'
          ], footer)
        }, { quoted: msg });
        return;
      }

      const premium = user.premium === true;
      const coinReward = pickRandom(premium ? PREMIUM_COINS : REGULAR_COINS);
      const bonusTable = premium ? PREMIUM_REWARDS : REGULAR_REWARDS;
      const bonusRewards = {};

      user.money = safeBalance(user.money) + coinReward;
      for (const [field, choices] of Object.entries(bonusTable)) {
        if (!Object.prototype.hasOwnProperty.call(user, field)) continue;
        const amount = pickRandom(choices);
        user[field] = safeBalance(user[field]) + amount;
        bonusRewards[field] = amount;
      }
      user.lastcoins = now;

      const resourceNames = {
        aqua: 'Water',
        rock: 'Rock',
        pancingan: 'Fishing supplies'
      };
      const lines = [
        `${premium ? 'Premium' : 'Standard'} mining reward claimed.`,
        `+${coinReward} GataCoins (balance: ${user.money})`
      ];
      const bonusLines = Object.entries(bonusRewards).map(([field, amount]) =>
        `+${amount} ${resourceNames[field]} (balance: ${user[field]})`
      );
      if (bonusLines.length) lines.push('', 'Bonus resources', ...bonusLines);
      lines.push('', `Next mining reward available in ${formatDuration(COOLDOWN_MS)}.`);

      await socket.sendMessage(from, {
        text: redDragon('GATACOINS MINING', lines, footer)
      }, { quoted: msg });
    });
  }
};
