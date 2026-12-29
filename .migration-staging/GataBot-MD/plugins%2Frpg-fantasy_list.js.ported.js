'use strict';

// Ported from GataNina-Li/GataBot-MD/plugins/rpg-fantasy_list.js.
// This is a read-only catalog command; it does not send unsolicited messages,
// change group settings, or modify the bot's local data.

const fs = require('fs/promises');
const path = require('path');
const { redDragon } = require('../lib/response-style');

const DATA_URL = 'https://raw.githubusercontent.com/GataNina-Li/module/main/imagen_json/anime.json';
const DATABASE_PATH = path.join(process.cwd(), 'fantasy.json');
const PAGE_SIZE = 10;
const MAX_DATA_BYTES = 3 * 1024 * 1024;
const MAX_DATABASE_BYTES = 4 * 1024 * 1024;
const CLASS_ORDER = [
  'Common',
  'Uncommon',
  'Rare',
  'Epic',
  'Legendary',
  'Sacred',
  'Supreme',
  'Transcendental'
];
const CLASS_TRANSLATIONS = new Map([
  ['común', 'Common'],
  ['poco común', 'Uncommon'],
  ['raro', 'Rare'],
  ['épico', 'Epic'],
  ['legendario', 'Legendary'],
  ['sagrado', 'Sacred'],
  ['supremo', 'Supreme'],
  ['transcendental', 'Transcendental']
]);
const TYPE_TRANSLATIONS = new Map([
  ['masculino', 'Male'],
  ['femenino', 'Female'],
  ['hombre', 'Male'],
  ['mujer', 'Female'],
  ['humano', 'Human'],
  ['demonio', 'Demon'],
  ['ángel', 'Angel'],
  ['diosa', 'Goddess'],
  ['dios', 'God'],
  ['vampiro', 'Vampire'],
  ['elfo', 'Elf'],
  ['bruja', 'Witch'],
  ['mago', 'Mage'],
  ['bestia', 'Beast']
]);

function translateClass(value) {
  const label = String(value || 'Unclassified').trim();
  return CLASS_TRANSLATIONS.get(label.toLocaleLowerCase('es')) || label;
}

function translateType(value) {
  const label = String(value || 'Unspecified').trim();
  return TYPE_TRANSLATIONS.get(label.toLocaleLowerCase('es')) || label;
}

async function readDatabase() {
  try {
    const stat = await fs.stat(DATABASE_PATH);
    if (!stat.isFile() || stat.size > MAX_DATABASE_BYTES) return [];
    const parsed = JSON.parse(await fs.readFile(DATABASE_PATH, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw new Error('The local fantasy ratings file could not be read as valid JSON.');
  }
}

async function fetchCharacters() {
  if (typeof fetch !== 'function') {
    throw new Error('This runtime does not provide global fetch (Node.js 18 or newer is required).');
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(DATA_URL, { signal: controller.signal });
    if (!response.ok) throw new Error(`The character catalog returned HTTP ${response.status}.`);
    const contentLength = Number(response.headers.get('content-length'));
    if (Number.isFinite(contentLength) && contentLength > MAX_DATA_BYTES) {
      throw new Error('The character catalog is larger than the allowed size.');
    }
    const body = await response.text();
    if (Buffer.byteLength(body, 'utf8') > MAX_DATA_BYTES) {
      throw new Error('The character catalog is larger than the allowed size.');
    }
    const parsed = JSON.parse(body);
    if (!parsed || !Array.isArray(parsed.infoImg)) {
      throw new Error('The character catalog has an unexpected format.');
    }
    return parsed.infoImg.filter(character => character && typeof character.name === 'string');
  } finally {
    clearTimeout(timeout);
  }
}

function calculatePrice(votes, character) {
  const basePrice = Number(character.price);
  if (!Number.isFinite(basePrice)) return null;
  const likes = votes.filter(vote => vote && vote.like).length;
  const superlikes = votes.filter(vote => vote && vote.superlike).length;
  const dislikes = votes.filter(vote => vote && vote.dislike).length;
  const likeIncrease = likes * (likes >= 50 ? 0.01 : 0.02);
  const superlikeIncrease = superlikes * (superlikes >= 50 ? 0.03 : 0.05);
  const dislikeDecrease = dislikes * 0.01;
  return Math.max(50, Math.round(basePrice + basePrice * likeIncrease + basePrice * superlikeIncrease - basePrice * dislikeDecrease));
}

function votesForCharacter(database, name) {
  const votes = [];
  for (const entry of database) {
    if (!entry || typeof entry !== 'object') continue;
    const user = Object.values(entry)[0];
    const flow = user && Array.isArray(user.flow) ? user.flow : [];
    for (const vote of flow) {
      if (vote && vote.character_name === name) votes.push(vote);
    }
  }
  return votes;
}

function formatPriceList(characters, database) {
  return characters
    .filter(character => Number.isFinite(Number(character.price)) && Number(character.price) >= 0)
    .map(character => {
      const basePrice = Number(character.price);
      const finalPrice = calculatePrice(votesForCharacter(database, character.name), character);
      const priceText = finalPrice !== basePrice
        ? `~\`${basePrice}\`~ → \`${finalPrice}\` 💰`
        : `\`${basePrice}\` 💰`;
      return { name: character.name, finalPrice, text: `• ${character.name} » ${priceText}` };
    })
    .sort((a, b) => a.finalPrice - b.finalPrice)
    .map(character => character.text);
}

function chunk(items, page) {
  const start = (page - 1) * PAGE_SIZE;
  return items.slice(start, start + PAGE_SIZE);
}

function formatGrouped(groups, page) {
  const sections = [];
  for (const [label, entries] of Object.entries(groups)) {
    const visible = entries.length <= PAGE_SIZE ? entries : chunk(entries, page);
    if (visible.length) sections.push(`*${label}:*\n${visible.map(name => `• ${name}`).join('\n')}`);
  }
  return sections.length ? sections.join('\n\n') : 'No entries on this page.';
}

async function run(ctx) {
  const { socket, from, msg, args = [], prefix = '.', footer = '' } = ctx;
  const reply = async (title, lines) => {
    const text = redDragon(title, lines, footer);
    return socket.sendMessage(from, { text }, msg ? { quoted: msg } : undefined);
  };

  try {
    const [characters, database] = await Promise.all([fetchCharacters(), readDatabase()]);
    const allNames = characters.map(character => `• ${character.name}`);
    const byClass = Object.create(null);
    const byType = Object.create(null);

    for (const character of characters) {
      const className = translateClass(character.class);
      (byClass[className] ||= []).push(character.name);
      const types = typeof character.type === 'string' ? character.type.split(',') : [];
      for (const value of types) {
        const typeName = translateType(value);
        (byType[typeName] ||= []).push(character.name);
      }
    }

    const sortedByClass = Object.fromEntries(
      Object.entries(byClass).sort((a, b) => {
        const ai = CLASS_ORDER.indexOf(a[0]);
        const bi = CLASS_ORDER.indexOf(b[0]);
        if (ai < 0 && bi < 0) return a[0].localeCompare(b[0]);
        if (ai < 0) return 1;
        if (bi < 0) return -1;
        return ai - bi;
      })
    );
    const sortedByType = Object.fromEntries(Object.entries(byType).sort(([a], [b]) => a.localeCompare(b)));
    const lowCost = formatPriceList(characters.filter(character => Number(character.price) >= 0 && Number(character.price) <= 700), database);
    const highCost = formatPriceList(characters.filter(character => Number(character.price) > 700), database);

    const groupLengths = [
      ...Object.values(sortedByClass).map(items => items.length),
      ...Object.values(sortedByType).map(items => items.length),
      allNames.length,
      lowCost.length,
      highCost.length
    ];
    const totalPages = Math.max(1, Math.ceil(Math.max(0, ...groupLengths) / PAGE_SIZE));
    const rawPage = String(args[0] || '').trim();
    const page = rawPage ? Number.parseInt(rawPage, 10) : 1;
    if (!Number.isInteger(page) || page < 1 || page > totalPages) {
      return reply('Fantasy Character Catalog', [`Invalid page. Choose a number from 1 to ${totalPages}.`]);
    }

    const prefixText = String(prefix || '.');
    const commandText = `${prefixText}fylista`;
    const lines = [
      `Page ${page} of ${totalPages} · ${characters.length} characters total.`,
      totalPages > 1 ? `For another page, use \`${commandText} ${page < totalPages ? page + 1 : 1}\`.` : '',
      '',
      '*All Characters*',
      chunk(allNames, page).join('\n') || 'No entries on this page.',
      '',
      '*Lower-Cost Characters (up to 700)*',
      (chunk(lowCost, page).length ? chunk(lowCost, page) : lowCost).join('\n') || 'No entries.',
      '',
      '*Higher-Cost Characters (over 700)*',
      (chunk(highCost, page).length ? chunk(highCost, page) : highCost).join('\n') || 'No entries.',
      '',
      '*Characters by Class*',
      formatGrouped(sortedByClass, page),
      '',
      '*Characters by Type*',
      formatGrouped(sortedByType, page)
    ].filter(line => line !== undefined);
    return reply('Fantasy Character Catalog', lines);
  } catch (error) {
    return reply('Fantasy Character Catalog', [`Could not load the catalog: ${error.message}`]);
  }
}

module.exports = {
  commands: ['fylista', 'fyl', 'fantasyl', 'fantasylista'],
  async run(ctx) {
    return run(ctx);
  }
};
