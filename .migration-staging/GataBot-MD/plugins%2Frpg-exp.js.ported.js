'use strict';

const { redDragon } = require('../lib/response-style');

const commands = [
  'xp',
  'experiencia',
  'esperiencia',
  'esperiensia',
  'experiensia',
  'exp',
  'coinsgata',
  'coins'
];

function findUserRecord(ctx, sender) {
  if (ctx.user && typeof ctx.user === 'object') return ctx.user;

  const db = ctx.db || ctx.database || (typeof global !== 'undefined' ? global.db : null);
  return db?.data?.users?.[sender] || db?.users?.[sender] || null;
}

async function run(ctx) {
  const { socket, from, msg } = ctx;
  const sender = msg?.key?.participant || msg?.sender || msg?.key?.remoteJid || from;
  const user = findUserRecord(ctx, sender);

  if (!socket || !from || !msg) return;

  if (!user) {
    const text = redDragon('RPG PROFILE', [
      'Your RPG profile is not available in the current user database.'
    ], ctx.footer || '');
    await socket.sendMessage(from, { text }, { quoted: msg });
    return;
  }

  const displayName = msg.pushName || String(sender || 'Unknown user').split('@')[0];
  const role = user.role || 'Adventurer';
  const lines = [
    `Name: ${displayName}`,
    `Experience: ${Number(user.exp) || 0}`,
    `Level: ${Number(user.level) || 0}`,
    `Role: ${role}`,
    `GataCoins: ${Number(user.money) || 0}`,
    `Tokens: ${Number(user.joincount) || 0}`,
    `Diamonds: ${Number(user.limit) || 0}`
  ];

  const text = redDragon('RPG PROFILE', lines, ctx.footer || '');
  await socket.sendMessage(from, { text }, { quoted: msg });
}

module.exports = { commands, async run(ctx) { return run(ctx); } };
