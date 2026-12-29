'use strict';

// Staging port of GataBot-MD's RPG leaderboard command.
// Move to plugins/rpg-leaderboard.js before loading so the helper path resolves.
const { redDragon } = require('../lib/response-style');

const COMMANDS = ['leaderboard', 'lb', 'top'];
const MAX_RANK = 20;
const SEPARATOR = '┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄';

function number(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function rankUsers(users, score) {
  return [...users].sort((a, b) => score(b) - score(a) || a.jid.localeCompare(b.jid));
}

function mentionableJid(jid) {
  return typeof jid === 'string' && jid.includes('@') && !jid.endsWith('@g.us');
}

function rankLabel(user, mentions) {
  mentions.add(user.jid);
  return `@${user.jid.split('@')[0]}`;
}

function formatRanking(title, users, limit, score, display, mentions) {
  const rows = users.slice(0, limit).map((user, index) =>
    `${index + 1}. ${rankLabel(user, mentions)} — *${display(score(user))}*`
  );

  return [`💠 *${title}*`, ...(rows.length ? rows : ['No ranked users found.'])].join('\n');
}

async function run(ctx) {
  const { socket, from, msg, args = [], footer = '' } = ctx;
  const usersData = ctx.db?.data?.users || global.db?.data?.users;
  const reply = async (text, mentions = []) => {
    if (!socket || typeof socket.sendMessage !== 'function') return;
    await socket.sendMessage(from, { text, mentions }, msg ? { quoted: msg } : undefined);
  };

  if (!usersData || typeof usersData !== 'object') {
    return reply(redDragon('RPG Leaderboard', ['Leaderboard data is not available.'], footer));
  }

  const users = Object.entries(usersData).map(([jid, value]) => ({
    ...(value && typeof value === 'object' ? value : {}),
    jid,
    exp: number(value?.exp),
    level: number(value?.level),
    role: typeof value?.role === 'string' && value.role.trim() ? value.role.trim() : 'Unranked',
    premium: Boolean(value?.premium),
    limit: number(value?.limit),
    joincount: number(value?.joincount),
    banco: number(value?.banco),
    money: number(value?.money)
  })).filter(user => mentionableJid(user.jid));

  const requested = Number.parseInt(args[0], 10);
  const limit = Number.isFinite(requested) ? Math.max(1, Math.min(MAX_RANK, requested)) : 10;
  const expRank = rankUsers(users, user => user.exp);
  const levelRank = rankUsers(users, user => user.level);
  // Role is a display label, so order roles by level rather than subtracting text values.
  const roleRank = rankUsers(users, user => user.level);
  const premiumRank = rankUsers(users, user => Number(user.premium));
  const diamondsRank = rankUsers(users, user => user.limit);
  const tokensRank = rankUsers(users, user => user.joincount);
  const bankRank = rankUsers(users, user => user.banco);
  const moneyRank = rankUsers(users, user => user.money);

  const sender = msg?.sender || msg?.key?.participant || ctx.sender || from;
  const senderRank = ranking => {
    const index = ranking.findIndex(user => user.jid === sender);
    return index < 0 ? 'Not ranked' : `${index + 1} of ${ranking.length}`;
  };
  const mentions = new Set();
  const sections = [
    `🏆 *RPG LEADERBOARD — TOP ${limit}*`,
    `Your position: *${senderRank(expRank)}* by XP`,
    SEPARATOR,
    formatRanking(`TOP ${limit} EXPERIENCE ⚡`, expRank, limit, user => user.exp, value => `${value} XP ⚡`, mentions),
    SEPARATOR,
    `💠 *TOP ${limit} LEVELS 🔅*\nYour position: *${senderRank(levelRank)}*\n${levelRank.slice(0, limit).map((user, i) => `${i + 1}. ${rankLabel(user, mentions)} — *Level ${user.level} 🔅*`).join('\n') || 'No ranked users found.'}`,
    SEPARATOR,
    `💠 *TOP ${limit} ROLES 💪*\nYour position: *${senderRank(roleRank)}*\n${roleRank.slice(0, limit).map((user, i) => `${i + 1}. ${rankLabel(user, mentions)} — *${user.role}* (Level ${user.level})`).join('\n') || 'No ranked users found.'}`,
    SEPARATOR,
    formatRanking('PREMIUM MEMBERS 🎟️', premiumRank, limit, user => Number(user.premium), value => value ? '✅ Premium' : '❌ Standard', mentions),
    SEPARATOR,
    formatRanking('DIAMONDS 💎', diamondsRank, limit, user => user.limit, value => `${value} 💎`, mentions),
    SEPARATOR,
    formatRanking('TOKENS 🪙', tokensRank, limit, user => user.joincount, value => `${value} 🪙`, mentions),
    SEPARATOR,
    `🏦 *TOP ${limit} BANK BALANCES*\nYour position: *${senderRank(bankRank)}*\n${bankRank.slice(0, limit).map((user, i) => `${i + 1}. ${rankLabel(user, mentions)} — *${user.banco} 🏦*`).join('\n') || 'No ranked users found.'}`,
    SEPARATOR,
    formatRanking('GATACOINS 🐈', moneyRank, limit, user => user.money, value => `${value} 🐈`, mentions)
  ];

  const text = redDragon('RPG Leaderboard', sections, footer);
  return reply(text, [...mentions]);
}

module.exports = { commands: COMMANDS, run };
