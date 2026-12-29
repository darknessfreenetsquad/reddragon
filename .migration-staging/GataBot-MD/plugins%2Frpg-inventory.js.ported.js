'use strict';

const { redDragon } = require('../lib/response-style');

const RESOURCE_FIELDS = [
  ['money', 'Coins'],
  ['exp', 'Experience'],
  ['limit', 'Diamonds / daily limit'],
  ['diamond', 'Diamonds'],
  ['joincount', 'Tokens'],
  ['emerald', 'Emeralds'],
  ['gold', 'Gold'],
  ['potion', 'Potions'],
  ['aqua', 'Water'],
  ['trash', 'Trash'],
  ['wood', 'Wood'],
  ['rock', 'Rock'],
  ['batu', 'Stone'],
  ['string', 'String'],
  ['iron', 'Iron'],
  ['coal', 'Coal'],
  ['common', 'Common boxes'],
  ['uncoommon', 'Uncommon boxes'],
  ['mythic', 'Mythic boxes'],
  ['legendary', 'Legendary boxes'],
  ['pet', 'Pet boxes'],
  ['petFood', 'Pet food'],
  ['gardenboxs', 'Garden boxes']
];

const EQUIPMENT_FIELDS = [
  ['pickaxe', 'Pickaxe'],
  ['sword', 'Sword'],
  ['armor', 'Armor'],
  ['fishingrod', 'Fishing rod'],
  ['pancing', 'Fishing tool'],
  ['bow', 'Bow'],
  ['armordurability', 'Armor durability'],
  ['sworddurability', 'Sword durability'],
  ['pickaxedurability', 'Pickaxe durability'],
  ['fishingroddurability', 'Fishing rod durability'],
  ['bowdurability', 'Bow durability']
];

const PET_FIELDS = [
  ['kuda', 'Horse'],
  ['kucing', 'Cat'],
  ['rubah', 'Fox'],
  ['anjing', 'Dog'],
  ['naga', 'Dragon'],
  ['phonix', 'Phoenix'],
  ['centaur', 'Centaur'],
  ['griffin', 'Griffin'],
  ['serigala', 'Wolf'],
  ['kyubi', 'Kyubi']
];

const FOOD_FIELDS = [
  ['makananpet', 'Pet food'],
  ['ayamb', 'Grilled chicken'],
  ['ayamg', 'Fried chicken'],
  ['sapir', 'Meat food'],
  ['ssapi', 'Beef steak'],
  ['makanannaga', 'Dragon food'],
  ['makananphonix', 'Phoenix food'],
  ['makanangriffin', 'Griffin food'],
  ['makanankyubi', 'Kyubi food'],
  ['makanancentaur', 'Centaur food']
];

const FARM_FIELDS = [
  ['mangga', 'Mangoes'],
  ['anggur', 'Grapes'],
  ['pisang', 'Bananas'],
  ['jeruk', 'Oranges'],
  ['apel', 'Apples'],
  ['bibitmangga', 'Mango seeds'],
  ['bibitanggur', 'Grape seeds'],
  ['bibitpisang', 'Banana seeds'],
  ['bibitjeruk', 'Orange seeds'],
  ['bibitapel', 'Apple seeds']
];

const FISH_FIELDS = [
  ['hiu', 'Sharks'],
  ['ikan', 'Fish'],
  ['dory', 'Surgeonfish'],
  ['orca', 'Killer whales'],
  ['paus', 'Whales'],
  ['cumi', 'Squid'],
  ['gurita', 'Octopus'],
  ['buntal', 'Blowfish'],
  ['udang', 'Shrimp'],
  ['lumba', 'Dolphins'],
  ['lobster', 'Lobsters'],
  ['kepiting', 'Crabs']
];

const ANIMAL_FIELDS = [
  ['banteng', 'Bull'],
  ['harimau', 'Tiger'],
  ['gajah', 'Elephant'],
  ['kambing', 'Goat'],
  ['panda', 'Panda'],
  ['buaya', 'Crocodile'],
  ['kerbau', 'Water buffalo'],
  ['sapi', 'Cow'],
  ['monyet', 'Monkey'],
  ['babihutan', 'Wild boar'],
  ['babi', 'Pig'],
  ['ayam', 'Chicken']
];

const MISSION_COOLDOWNS = [
  ['lastmiming', 'Mining experience', 10 * 60 * 1000],
  ['lastcoins', 'Mining coins', 10 * 60 * 1000],
  ['lastdiamantes', 'Mining diamonds', 15 * 60 * 1000],
  ['lastcofre', 'Treasure chest', 24 * 60 * 60 * 1000],
  ['lastberburu', 'Hunt', 45 * 60 * 1000],
  ['lastadventure', 'Adventure', 25 * 60 * 1000],
  ['lasthourly', 'Hourly reward', 60 * 60 * 1000],
  ['lastclaim', 'Claim reward', 2 * 60 * 60 * 1000],
  ['lastweekly', 'Weekly reward', 3 * 24 * 60 * 60 * 1000],
  ['lastmonthly', 'Monthly reward', 5 * 24 * 60 * 60 * 1000]
];

function valueOf(user, key) {
  const value = user && user[key];
  if (value === null || value === undefined || value === '') return '0';
  return String(value);
}

function formatFields(user, fields) {
  return fields.map(([key, label]) => `${label}: ${valueOf(user, key)}`);
}

function remaining(timestamp, cooldown, now) {
  const elapsed = now - Number(timestamp || 0);
  return elapsed >= cooldown ? 'Available' : `${Math.ceil((cooldown - elapsed) / 60000)} min remaining`;
}

function getCommand(ctx) {
  if (typeof ctx.command === 'string') return ctx.command.toLowerCase();
  const text = ctx.msg?.message?.conversation ||
    ctx.msg?.message?.extendedTextMessage?.text ||
    ctx.msg?.text || '';
  const prefix = typeof ctx.prefix === 'string' ? ctx.prefix : '.';
  const token = String(text).trim().split(/\s+/)[0] || '';
  return token.startsWith(prefix) ? token.slice(prefix.length).toLowerCase() : '';
}

function findMention(ctx) {
  const content = ctx.msg?.message || {};
  const context = content.extendedTextMessage?.contextInfo ||
    content.imageMessage?.contextInfo ||
    content.videoMessage?.contextInfo || {};
  return Array.isArray(context.mentionedJid) ? context.mentionedJid[0] : null;
}

function getSender(ctx) {
  return ctx.sender || ctx.msg?.key?.participant || ctx.msg?.key?.remoteJid || null;
}

function displayName(ctx, jid) {
  const participant = ctx.groupMetadata?.participants?.find(entry =>
    entry.id === jid || entry.jid === jid
  );
  return participant?.notify || participant?.name || `@${String(jid || '').split('@')[0]}`;
}

function missionLines(user) {
  const now = Date.now();
  return MISSION_COOLDOWNS.map(([key, label, cooldown]) =>
    `${label}: ${remaining(user[key], cooldown, now)}`
  );
}

function leaderboardPosition(users, userId, key) {
  const ranked = Object.entries(users || {}).sort((left, right) =>
    Number(right[1]?.[key] || 0) - Number(left[1]?.[key] || 0)
  );
  const position = ranked.findIndex(([id]) => id === userId);
  return position < 0 ? 'Not ranked' : `#${position + 1} of ${ranked.length}`;
}

module.exports = {
  commands: ['inventory', 'inv', 'inventario', 'alimentos'],

  async run(ctx) {
    const { socket, from, msg, args, prefix, footer } = ctx;
    const users = global.db?.data?.users || {};
    const sender = getSender(ctx);
    const target = findMention(ctx) || sender;
    const user = target ? users[target] : null;
    const command = getCommand(ctx);
    const view = String(Array.isArray(args) ? args[0] || '' : '').toLowerCase();
    const targetName = displayName(ctx, target);
    const lines = [];
    let title = 'RPG INVENTORY';

    if (!target || !user) {
      lines.push('No saved RPG inventory data was found for this player.');
    } else if (command === 'alimentos') {
      title = 'RPG FOOD, ANIMALS & FARM';
      lines.push('Food and supplies', ...formatFields(user, FOOD_FIELDS));
      lines.push('', 'Farm produce and seeds', ...formatFields(user, FARM_FIELDS));
      lines.push('', 'Animals in reserve', ...formatFields(user, ANIMAL_FIELDS));
      lines.push('', 'Fish collection', ...formatFields(user, FISH_FIELDS));
    } else if (view === '2' || view === 'combat') {
      title = 'RPG COMBAT & PETS';
      lines.push(`Player: ${targetName}`, `Health: ${valueOf(user, 'health')}`, `Level: ${valueOf(user, 'level')}`, `Role: ${user.role || 'Unassigned'}`);
      lines.push('', 'Equipment', ...formatFields(user, EQUIPMENT_FIELDS));
      lines.push('', 'Pets', ...formatFields(user, PET_FIELDS));
    } else if (view === '3' || view === 'missions') {
      title = 'RPG MISSION STATUS';
      lines.push(`Player: ${targetName}`, ...missionLines(user));
    } else if (view === '4' || view === 'full') {
      title = 'RPG COMPLETE INVENTORY';
      lines.push(`Player: ${targetName}`, `Health: ${valueOf(user, 'health')}`, `Level: ${valueOf(user, 'level')}`, `Role: ${user.role || 'Unassigned'}`);
      lines.push('', 'Resources and boxes', ...formatFields(user, RESOURCE_FIELDS));
      lines.push('', 'Equipment', ...formatFields(user, EQUIPMENT_FIELDS));
      lines.push('', 'Pets', ...formatFields(user, PET_FIELDS));
      lines.push('', 'Food and farm', ...formatFields(user, FOOD_FIELDS), ...formatFields(user, FARM_FIELDS));
      lines.push('', 'Missions', ...missionLines(user));
    } else if (view === '1' || view === 'overview' || !view) {
      title = 'RPG INVENTORY OVERVIEW';
      lines.push(`Player: ${targetName}`, `Health: ${valueOf(user, 'health')}`, `Level: ${valueOf(user, 'level')}`, `Role: ${user.role || 'Unassigned'}`);
      lines.push('', 'Core resources', ...formatFields(user, [
        ['money', 'Coins'], ['exp', 'Experience'], ['limit', 'Diamonds / daily limit'], ['diamond', 'Diamonds'], ['joincount', 'Tokens'], ['bank', 'Bank']
      ]));
      lines.push('', 'Leaderboard positions', `Level: ${leaderboardPosition(users, target, 'level')}`, `Coins: ${leaderboardPosition(users, target, 'money')}`, `Diamonds: ${leaderboardPosition(users, target, 'diamond')}`);
      lines.push('', 'Views', `${prefix || '.'}inventory 2 — combat and pets`, `${prefix || '.'}inventory 3 — mission status`, `${prefix || '.'}inventory 4 — complete inventory`, `${prefix || '.'}alimentos — food, animals and farm`);
    } else {
      title = 'RPG INVENTORY HELP';
      lines.push('Choose a view:', `${prefix || '.'}inventory 1 — overview`, `${prefix || '.'}inventory 2 — combat and pets`, `${prefix || '.'}inventory 3 — mission status`, `${prefix || '.'}inventory 4 — complete inventory`, `${prefix || '.'}alimentos — food, animals and farm`);
    }

    const mentions = target && target.includes('@') ? [target] : [];
    await socket.sendMessage(from, {
      text: redDragon(title, lines, footer),
      ...(mentions.length ? { mentions } : {})
    }, { quoted: msg });
  }
};
