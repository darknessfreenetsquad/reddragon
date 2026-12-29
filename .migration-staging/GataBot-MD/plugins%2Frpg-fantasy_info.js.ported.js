'use strict';

// Ported from GataNina-Li/GataBot-MD/plugins/rpg-fantasy_info.js.
// This staged plugin is read-only: it never changes player or session data.

const fs = require('node:fs');
const path = require('node:path');
const { redDragon } = require('../lib/response-style');

const FANTASY_DB_PATH = path.resolve(process.cwd(), 'fantasy.json');
const CATALOG_URL = 'https://raw.githubusercontent.com/GataNina-Li/module/main/imagen_json/anime.json';
const AI_URL = 'https://api.cafirexos.com/api/chatgpt';
const REQUEST_TIMEOUT_MS = 8000;
const MAX_CHARACTER_QUERY_LENGTH = 100;
const MAX_AI_ANSWER_LENGTH = 1200;

const QUESTION_POOL = [
  'What is the character’s full name, and do they have any aliases?',
  'In which work does this character appear, and what role do they play?',
  'What is the character’s background or origin story?',
  'What are the character’s most distinctive abilities or traits?',
  'How would you describe the character’s personality and motivations?',
  'Who created this character, and how have they been received by audiences?',
  'What relationships with allies, rivals, or family members shape this character?',
  'How does the character change over the course of the story?',
  'What themes or ideas does this character represent?',
  'What is an interesting or lesser-known fact about this character?',
  'Has this character appeared in adaptations or other media?',
  'What is the character’s cultural impact or legacy?'
];

async function fetchJson(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { accept: 'application/json' }
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

function asText(value, fallback = 'Not available') {
  if (value === null || value === undefined || value === '') return fallback;
  return String(value);
}

function loadFantasyData() {
  try {
    if (!fs.existsSync(FANTASY_DB_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(FANTASY_DB_PATH, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getCharacterRatings(fantasyDb, characterName) {
  const ratings = { likes: 0, superlikes: 0, dislikes: 0 };
  for (const record of fantasyDb) {
    const playerId = record && Object.keys(record)[0];
    const votes = playerId && record[playerId] && record[playerId].flow;
    if (!Array.isArray(votes)) continue;
    for (const vote of votes) {
      if (!vote || vote.character_name !== characterName) continue;
      if (vote.like) ratings.likes += 1;
      if (vote.superlike) ratings.superlikes += 1;
      if (vote.dislike) ratings.dislikes += 1;
    }
  }
  ratings.total = ratings.likes + ratings.superlikes + ratings.dislikes;
  return ratings;
}

function getOwnershipStatus(fantasyDb, characterCode) {
  for (const record of fantasyDb) {
    const playerId = record && Object.keys(record)[0];
    const inventory = playerId && record[playerId] && record[playerId].fantasy;
    if (Array.isArray(inventory) && inventory.some(item => item && item.id === characterCode)) {
      // Do not reveal another player's contact name or account identifier.
      return 'Owned by a player';
    }
  }
  return 'Available';
}

function selectQuestions(count) {
  const shuffled = [...QUESTION_POOL];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled.slice(0, Math.min(count, shuffled.length));
}

async function askAboutCharacter(question, characterName) {
  const url = new URL(AI_URL);
  url.searchParams.set('text', `${question} Character: ${characterName}`);
  // Deliberately omit the invoking user's name; only the character query is sent.
  url.searchParams.set('name', 'RPG character guide');
  url.searchParams.set('prompt', 'Answer only the supplied question.');
  try {
    const payload = await fetchJson(url);
    const answer = payload && payload.resultado;
    if (typeof answer !== 'string' || !answer.trim()) return null;
    return answer.trim().slice(0, MAX_AI_ANSWER_LENGTH);
  } catch {
    return null;
  }
}

async function replyText(socket, from, msg, title, lines) {
  const text = redDragon(title, lines);
  return socket.sendMessage(from, { text }, msg ? { quoted: msg } : undefined);
}

async function run(ctx) {
  const { socket, from, msg, args = [], prefix = '.', footer = '' } = ctx;
  const query = args.join(' ').trim().slice(0, MAX_CHARACTER_QUERY_LENGTH);

  if (!query) {
    return replyText(socket, from, msg, 'Fantasy character information', [
      `Enter a character name or code. Example: ${prefix}fantasyinfo Naruto`,
      `Use ${prefix}fantasyl or ${prefix}fyl to browse available characters.`
    ]);
  }

  let catalog;
  try {
    catalog = await fetchJson(CATALOG_URL);
  } catch {
    return replyText(socket, from, msg, 'Fantasy character information', [
      'The character catalog is temporarily unavailable. Please try again later.',
      footer
    ]);
  }

  const characters = catalog && Array.isArray(catalog.infoImg) ? catalog.infoImg : [];
  const normalizedQuery = query.toLocaleLowerCase();
  const character = characters.find(item => item && (
    (typeof item.name === 'string' && item.name.toLocaleLowerCase() === normalizedQuery) ||
    (item.code !== undefined && String(item.code) === query)
  ));

  if (!character) {
    return replyText(socket, from, msg, 'Fantasy character information', [
      `No character matched “${query}”. Enter the character’s exact name or code.`,
      `Browse the character list with ${prefix}fantasyl or ${prefix}fyl.`,
      footer
    ]);
  }

  const characterName = asText(character.name);
  const characterCode = asText(character.code, '');
  const fantasyDb = loadFantasyData();
  const ratings = getCharacterRatings(fantasyDb, characterName);
  const ownership = getOwnershipStatus(fantasyDb, characterCode);
  const isPremium = Boolean(ctx.user && ctx.user.premiumTime);
  const questions = selectQuestions(isPremium ? 5 : 1);

  await replyText(socket, from, msg, 'Fantasy character information', [
    `Loading details for ${characterName}…`
  ]);

  // The number of third-party AI requests is capped at five and each request times out.
  const answers = [];
  for (const question of questions) {
    answers.push(await askAboutCharacter(question, characterName));
  }

  const lines = [
    `Name: ${characterName}`,
    `Origin: ${asText(character.desp)}`,
    `Price: ${asText(character.price)}`,
    `Class: ${asText(character.class)}`,
    `Type: ${asText(character.type)}`,
    `Code: ${characterCode || 'Not available'}`,
    `Description: ${asText(character.info)}`,
    '',
    `Character rating count: ${ratings.total}`,
    `Likes: ${ratings.likes} | Superlikes: ${ratings.superlikes} | Dislikes: ${ratings.dislikes}`,
    `Status: ${ownership}`,
    '',
    '*Experimental AI information*'
  ];

  const successfulAnswers = questions
    .map((question, index) => answers[index] ? `• ${question}\n${answers[index]}` : null)
    .filter(Boolean);

  if (successfulAnswers.length) {
    lines.push(...successfulAnswers);
    if (successfulAnswers.length < questions.length) {
      lines.push('Some AI answers could not be retrieved.');
    }
  } else {
    lines.push('AI information is temporarily unavailable.');
  }

  if (!isPremium && successfulAnswers.length) {
    lines.push(`Premium access can provide more AI details. Check ${prefix}fychange, ${prefix}fycambiar, or ${prefix}pase premium for current options.`);
  }
  if (footer) lines.push(footer);

  const caption = redDragon('Fantasy character details', lines);
  const imageUrl = typeof character.url === 'string' ? character.url : '';
  let safeImageUrl = null;
  try {
    const parsedImageUrl = new URL(imageUrl);
    if (parsedImageUrl.protocol === 'https:') safeImageUrl = parsedImageUrl.toString();
  } catch {
    // Invalid or non-HTTPS image URLs are ignored; the details remain available as text.
  }

  if (safeImageUrl) {
    return socket.sendMessage(from, {
      image: { url: safeImageUrl },
      caption
    }, msg ? { quoted: msg } : undefined);
  }
  return socket.sendMessage(from, { text: caption }, msg ? { quoted: msg } : undefined);
}

module.exports = {
  commands: ['fantasyinfo', 'fyinfo'],
  async run(ctx) {
    return run(ctx);
  }
};
