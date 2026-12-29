'use strict';

const { redDragon } = require('../lib/response-style');

const COOLDOWN_MS = 30 * 60 * 1000;
const STATE_KEY = 'rpgChristmasClaims';
const pendingByPlayer = new Map();
const MAX_PENDING_PLAYERS = 5000;

const holidayMessages = [
  'Merry Christmas! May every moment be filled with joy and love.',
  'Wishing you a season full of light, peace, and harmony.',
  'May the Christmas spirit brighten your path and bring you happiness.',
  'Thank you for your support. Sending you our very best wishes this Christmas.',
  'Good luck, good health, and success in the coming year!',
  'May the magic of Christmas shine in your home and in your heart.',
  'Thank you for being part of our community. Happy holidays!',
  'May all your dreams come true in this season of kindness.',
  'May you receive as many blessings as there are stars in the Christmas sky.',
  'Thank you for an amazing year. May Christmas bring peace and hope.',
  'Sending you a warm holiday hug.',
  'Never lose your sense of wonder. Merry Christmas and a happy New Year!',
  'May you share special moments with the people you love this holiday season.',
  'We are grateful for every moment with you this year. Merry Christmas!',
  'May the sound of Christmas bells fill your life with joy.',
  'Please accept this message as a small gift of happiness.',
  'Christmas is better when shared with special people. Thanks for being here!',
  'May this season be the beginning of wonderful things for you.',
  'Enjoy, laugh, and celebrate with those close to you. Merry Christmas!',
  'Thank you for your support this year. We wish you the very best this holiday season.'
];

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function nonNegativeInteger(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? number : 0;
}

function formatDuration(milliseconds) {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
}

function withPlayerLock(key, operation) {
  const previous = pendingByPlayer.get(key) || Promise.resolve();
  const current = previous.catch(() => {}).then(operation);
  pendingByPlayer.set(key, current);
  return current.finally(() => {
    if (pendingByPlayer.get(key) === current) pendingByPlayer.delete(key);
  });
}

function getSender(ctx, from, msg) {
  return String(
    ctx.sender ||
    ctx.senderNumber ||
    msg?.key?.participant ||
    (String(from || '').endsWith('@s.whatsapp.net') ? from : '')
  ).trim();
}

module.exports = {
  commands: ['navidad', 'navidad2', 'christmas'],

  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    const sender = getSender(ctx, from, msg);

    if (!sender) {
      await socket.sendMessage(from, {
        text: redDragon('CHRISTMAS GIFT', [
          'Your player identity could not be verified, so no reward was recorded.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    if (typeof ctx.getUserConfig !== 'function' || typeof ctx.setUserConfig !== 'function') {
      await socket.sendMessage(from, {
        text: redDragon('CHRISTMAS GIFT', [
          'Persistent reward storage is unavailable. Please try again later.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    if (pendingByPlayer.size >= MAX_PENDING_PLAYERS && !pendingByPlayer.has(sender)) {
      pendingByPlayer.delete(pendingByPlayer.keys().next().value);
    }

    const lockKey = `${ctx.sessionNumber || ''}:${sender}`;
    await withPlayerLock(lockKey, async () => {
      const config = await ctx.getUserConfig() || {};
      const saved = config[STATE_KEY] && typeof config[STATE_KEY] === 'object'
        ? config[STATE_KEY]
        : {};
      const players = saved.players && typeof saved.players === 'object'
        ? saved.players
        : {};
      const prior = players[sender] && typeof players[sender] === 'object'
        ? players[sender]
        : {};
      const now = Date.now();
      const lastClaimAt = nonNegativeInteger(prior.lastClaimAt);
      const remaining = COOLDOWN_MS - (now - lastClaimAt);

      if (lastClaimAt > 0 && remaining > 0) {
        await socket.sendMessage(from, {
          text: redDragon('CHRISTMAS GIFT COOLDOWN', [
            `You have already claimed your Christmas gift. Try again in ${formatDuration(remaining)}.`,
            'Your reward balances have not changed.'
          ], footer)
        }, { quoted: msg });
        return;
      }

      // Use the source plugin's free-tier ranges. This bot context has no supported
      // premium-status helper or shared RPG user database to safely integrate with.
      const rewards = {
        exp: randomInt(1500, 5000),
        money: randomInt(800, 4000),
        potion: randomInt(1, 3),
        tiketcoin: randomInt(1, 2),
        eleksirb: randomInt(1, 4),
        umpan: randomInt(10, 50)
      };
      const balances = {};
      for (const [item, amount] of Object.entries(rewards)) {
        balances[item] = nonNegativeInteger(prior.balances?.[item]) + amount;
      }

      const nextPlayers = {
        ...players,
        [sender]: { lastClaimAt: now, balances }
      };
      await ctx.setUserConfig({
        ...config,
        [STATE_KEY]: { ...saved, players: nextPlayers }
      });

      const rewardLines = Object.entries(rewards).map(([item, amount]) =>
        `+${amount} ${item} (total: ${balances[item]})`
      );
      const message = holidayMessages[randomInt(0, holidayMessages.length - 1)];

      await socket.sendMessage(from, {
        text: redDragon('CHRISTMAS GIFT', [
          message,
          'Free-tier rewards have been added to your seasonal ledger:',
          ...rewardLines,
          `Next gift available in ${formatDuration(COOLDOWN_MS)}.`
        ], footer)
      }, { quoted: msg });
    });
  }
};
