'use strict';

const fs = require('fs');
const path = require('path');
const axios = require('axios');
const { redDragon } = require('../lib/response-style');

const FANTASY_DB_PATH = path.join(process.cwd(), 'fantasy.json');
const CHARACTER_DATA_URL = 'https://raw.githubusercontent.com/GataNina-Li/module/main/imagen_json/anime.json';
const RANKING_LIMIT = 5;
const CHARACTER_LIST_LIMIT = 40;
const CACHE_TTL_MS = 10 * 60 * 1000;

const CLASS_ORDER = [
  'Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Sacred', 'Supreme', 'Transcendental'
];
const CLASS_TRANSLATIONS = {
  Común: 'Common',
  'Poco Común': 'Uncommon',
  Raro: 'Rare',
  Épico: 'Epic',
  Legendario: 'Legendary',
  Sagrado: 'Sacred',
  Supremo: 'Supreme',
  Transcendental: 'Transcendental'
};

let characterDataCache = null;
let characterDataCachedAt = 0;

function asCount(value) {
  const count = Number(value);
  return Number.isFinite(count) && count > 0 ? count : 0;
}

function getUserId(entry) {
  return entry && typeof entry === 'object' ? Object.keys(entry)[0] : undefined;
}

function getPayload(entry) {
  const userId = getUserId(entry);
  return userId ? entry[userId] : null;
}

function getRecord(payload) {
  if (!payload || !payload.record) return {};
  return Array.isArray(payload.record) ? (payload.record[0] || {}) : payload.record;
}

function normalizeJid(value) {
  if (typeof value !== 'string') return null;
  const jid = value.trim().replace(/^@/, '');
  if (/^\d{1,20}@(s\.whatsapp\.net|lid)$/.test(jid)) return jid;
  const digits = jid.replace(/\D/g, '');
  return digits ? `${digits}@s.whatsapp.net` : null;
}

function selectedUserId(ctx) {
  const { msg, args = [], isGroup } = ctx;
  const quoted = msg?.message?.extendedTextMessage?.contextInfo?.participant
    || msg?.message?.imageMessage?.contextInfo?.participant
    || msg?.message?.videoMessage?.contextInfo?.participant;
  const mentioned = msg?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
  const requested = args.join(' ').trim();
  if (mentioned) return normalizeJid(mentioned);
  if (requested) return normalizeJid(requested);
  if (quoted) return normalizeJid(quoted);

  const sender = msg?.key?.participant || msg?.participant;
  if (sender) return normalizeJid(sender);
  if (!isGroup) return normalizeJid(msg?.key?.remoteJid || ctx.from);
  return null;
}

function getMessageText(msg) {
  return msg?.message?.conversation
    || msg?.message?.extendedTextMessage?.text
    || msg?.message?.imageMessage?.caption
    || msg?.message?.videoMessage?.caption
    || '';
}

function commandName(ctx) {
  if (typeof ctx.command === 'string') return ctx.command.toLowerCase();
  const text = getMessageText(ctx.msg).trim();
  const prefix = typeof ctx.prefix === 'string' ? ctx.prefix : '';
  const token = text.split(/\s+/)[0] || '';
  return (prefix && token.startsWith(prefix) ? token.slice(prefix.length) : token).toLowerCase();
}

function className(value) {
  return CLASS_TRANSLATIONS[value] || (CLASS_ORDER.includes(value) ? value : 'Unlisted class');
}

function getCharacterInfo(character, infoImg) {
  return infoImg.find(item => item && (
    (character.id != null && String(item.code) === String(character.id))
    || (character.name && item.name && item.name.toLowerCase() === character.name.toLowerCase())
  ));
}

function userCollection(payload) {
  return Array.isArray(payload?.fantasy) ? payload.fantasy : [];
}

function ratingCounts(payload) {
  const flow = Array.isArray(payload?.flow) ? payload.flow : [];
  if (flow.length) {
    return flow.reduce((counts, item) => {
      if (item?.like) counts.likes += 1;
      if (item?.superlike) counts.superlikes += 1;
      if (item?.dislike) counts.dislikes += 1;
      return counts;
    }, { likes: 0, superlikes: 0, dislikes: 0 });
  }
  const record = getRecord(payload);
  return {
    likes: asCount(record.total_like),
    superlikes: asCount(record.total_superlike),
    dislikes: asCount(record.total_dislike)
  };
}

function position(index) {
  return ['🥇', '🥈', '🥉'][index] || `${index + 1}.`;
}

function mentionLine(index, userId, detail) {
  const number = String(userId || '').split('@')[0];
  return `*${position(index)}* @${number} — ${detail}`;
}

function rankingBlock(title, rows) {
  return `> *${title}*\n${rows.length ? rows.join('\n') : 'No entries yet.'}`;
}

function aggregateUsers(fantasyDb, infoImg) {
  return fantasyDb.map(entry => {
    const userId = getUserId(entry);
    const payload = getPayload(entry) || {};
    const collection = userCollection(payload);
    const record = getRecord(payload);
    const classCounts = {};
    let highest = null;

    for (const character of collection) {
      const info = getCharacterInfo(character, infoImg);
      if (!info) continue;
      const rarity = className(info.class);
      classCounts[rarity] = (classCounts[rarity] || 0) + 1;
      const price = Number(info.price);
      if (Number.isFinite(price) && (!highest || price > highest.price)) {
        highest = { name: character.name || info.name || 'Unknown character', price };
      }
    }

    const ratings = asCount(record.total_like) + asCount(record.total_dislike) + asCount(record.total_superlike);
    const transfers = asCount(record.total_character_transfer);
    const bestClass = Object.keys(classCounts).sort((a, b) => {
      const rankDifference = CLASS_ORDER.indexOf(b) - CLASS_ORDER.indexOf(a);
      return rankDifference || classCounts[b] - classCounts[a];
    })[0];

    return {
      userId,
      payload,
      collection,
      ratings,
      transfers,
      highest,
      bestClass,
      bestClassCount: bestClass ? classCounts[bestClass] : 0
    };
  }).filter(user => user.userId);
}

function buildRankings(users) {
  const top = (items, selector) => items
    .filter(item => selector(item) > 0)
    .sort((a, b) => selector(b) - selector(a))
    .slice(0, RANKING_LIMIT);

  const characters = top(users, user => user.collection.length)
    .map((user, index) => mentionLine(index, user.userId, `${user.collection.length} character${user.collection.length === 1 ? '' : 's'}`));

  const ratings = top(users, user => user.ratings)
    .map((user, index) => mentionLine(index, user.userId, `${user.ratings} rating${user.ratings === 1 ? '' : 's'}`));

  const transfers = top(users, user => user.transfers)
    .map((user, index) => mentionLine(index, user.userId, `${user.transfers} transfer${user.transfers === 1 ? '' : 's'}`));

  const highestPrices = users.filter(user => user.highest)
    .sort((a, b) => b.highest.price - a.highest.price)
    .slice(0, RANKING_LIMIT)
    .map((user, index) => mentionLine(index, user.userId, `${user.highest.name} — ${user.highest.price} coins`));

  const classes = users.filter(user => user.bestClass)
    .sort((a, b) => CLASS_ORDER.indexOf(b.bestClass) - CLASS_ORDER.indexOf(a.bestClass)
      || b.bestClassCount - a.bestClassCount)
    .slice(0, RANKING_LIMIT)
    .map((user, index) => mentionLine(index, user.userId, `${user.bestClass} — ${user.bestClassCount} character${user.bestClassCount === 1 ? '' : 's'}`));

  return [
    rankingBlock('Most characters collected', characters),
    rankingBlock('Most character ratings', ratings),
    rankingBlock('Most character transfers', transfers),
    rankingBlock('Highest-value character owned', highestPrices),
    rankingBlock('Best character class', classes)
  ];
}

function buildProfile(targetId, payload, infoImg, prefix) {
  const collection = userCollection(payload);
  const ratings = ratingCounts(payload);
  const record = getRecord(payload);
  const totalRatings = ratings.likes + ratings.superlikes + ratings.dislikes;
  const transfers = asCount(record.total_character_transfer);
  const tiers = {};
  const prices = [];

  for (const character of collection) {
    const info = getCharacterInfo(character, infoImg);
    const tier = info ? className(info.class) : 'Unlisted class';
    if (!tiers[tier]) tiers[tier] = [];
    tiers[tier].push(character);
    if (info && Number.isFinite(Number(info.price))) {
      prices.push({ name: character.name || info.name || 'Unknown character', price: Number(info.price) });
    }
  }

  const collectionLines = [];
  for (const tier of CLASS_ORDER.concat(['Unlisted class'])) {
    const characters = tiers[tier] || [];
    if (!characters.length) continue;
    const shown = characters.slice(0, CHARACTER_LIST_LIMIT);
    collectionLines.push(`*${tier}:* ${shown.map(character => `${character.name || 'Unknown'} (${character.id ?? 'no ID'})`).join(', ')}`);
    if (characters.length > shown.length) {
      collectionLines.push(`…and ${characters.length - shown.length} more in this class.`);
    }
  }

  prices.sort((a, b) => a.price - b.price);
  const cheapest = prices[0];
  const mostExpensive = prices[prices.length - 1];
  const challengeUser = global.db?.data?.users?.[targetId] || {};
  const challengeLevel = Number(challengeUser.fantasy_character2);
  const challengeStatus = Number.isFinite(challengeLevel)
    ? `Collection reward progress: level ${challengeLevel}.`
    : 'Reward challenge progress is not available in this bot database.';

  return [
    `Player: @${String(targetId).split('@')[0]}`,
    `Characters collected: ${collection.length}`,
    ... (collectionLines.length ? collectionLines : ['No characters found in this collection.']),
    `Ratings: ${totalRatings} total (👍 ${ratings.likes}, ❤️ ${ratings.superlikes}, 👎 ${ratings.dislikes})`,
    `Character transfers: ${transfers}`,
    `Lowest-value character: ${cheapest ? `${cheapest.name} — ${cheapest.price} coins` : 'Not available.'}`,
    `Highest-value character: ${mostExpensive ? `${mostExpensive.name} — ${mostExpensive.price} coins` : 'Not available.'}`,
    challengeStatus,
    `Tip: use ${prefix || '.'}fy to browse the Fantasy character collection.`
  ];
}

async function loadCharacterData() {
  if (characterDataCache && Date.now() - characterDataCachedAt < CACHE_TTL_MS) {
    return characterDataCache;
  }
  const response = await axios.get(CHARACTER_DATA_URL, { timeout: 12000 });
  if (!Array.isArray(response.data?.infoImg)) {
    throw new Error('The character metadata response did not contain an infoImg list.');
  }
  characterDataCache = response.data;
  characterDataCachedAt = Date.now();
  return characterDataCache;
}

module.exports = {
  commands: ['fantasymy', 'fymy', 'fyranking', 'fytendencia'],
  async run(ctx) {
    const { socket, from, msg, args = [], prefix, footer } = ctx;
    const targetId = selectedUserId({ ...ctx, args });
    if (!targetId) {
      await socket.sendMessage(from, {
        text: redDragon('RPG FANTASY', ['I could not identify the group sender. Mention a player or reply to their message to view their profile.'], footer)
      }, { quoted: msg });
      return;
    }

    let fantasyDb;
    try {
      if (!fs.existsSync(FANTASY_DB_PATH)) {
        throw new Error('The Fantasy database file (fantasy.json) is missing.');
      }
      fantasyDb = JSON.parse(fs.readFileSync(FANTASY_DB_PATH, 'utf8'));
      if (!Array.isArray(fantasyDb)) throw new Error('The Fantasy database has an unexpected format.');
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('RPG FANTASY', [error.message], footer)
      }, { quoted: msg });
      return;
    }

    const targetEntry = fantasyDb.find(entry => getUserId(entry) === targetId);
    if (!targetEntry) {
      await socket.sendMessage(from, {
        text: redDragon('RPG FANTASY', [
          'No character collection was found for this player.',
          `Use ${prefix || '.'}fantasy or ${prefix || '.'}fy to acquire a character first.`
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const data = await loadCharacterData();
      const users = aggregateUsers(fantasyDb, data.infoImg);
      const alias = commandName(ctx);
      const profileOnly = alias === 'fantasymy' || alias === 'fymy';
      const lines = [];

      if (!profileOnly) {
        lines.push(...buildRankings(users), '┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄');
      }
      lines.push(...buildProfile(targetId, getPayload(targetEntry), data.infoImg, prefix));
      lines.push('Character information is provided by the Fantasy catalog.');

      const mentioned = [...new Set(lines.join('\n').match(/(?<=@)\d{1,20}/g) || [])]
        .slice(0, RANKING_LIMIT + 1)
        .map(number => `${number}@s.whatsapp.net`);
      await socket.sendMessage(from, {
        text: redDragon(profileOnly ? 'RPG FANTASY PROFILE' : 'RPG FANTASY TRENDS', lines, footer),
        mentions: mentioned
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('RPG FANTASY ERROR', [
          'Character metadata could not be loaded. Try again later.',
          error.message ? `Details: ${error.message}` : ''
        ], footer)
      }, { quoted: msg });
    }
  }
};
