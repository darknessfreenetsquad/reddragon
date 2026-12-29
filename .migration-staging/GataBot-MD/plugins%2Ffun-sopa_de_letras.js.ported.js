'use strict';

const { redDragon } = require('../lib/response-style');

const BOARD_SIZE = 16;
const ROUND_MS = 3 * 60 * 1000;
const REMINDER_MS = 2 * 60 * 1000;
const MAX_ATTEMPTS = 3;
const sessions = new Map();

const WORDS = [
  'ALGORITHM', 'ANDROID', 'ANIME', 'ARCHITECT', 'ART', 'ASTRONOMY', 'AVATAR',
  'BIOLOGY', 'CARTOGRAPHY', 'CINEMATIC', 'SCIENCE', 'CODING', 'CROSSWORD',
  'ECONOMY', 'EINSTEIN', 'ENCYCLOPEDIA', 'STUDIOS', 'SUDOKU', 'TECHNOLOGY',
  'TERMINATOR', 'TETRIS', 'TIKTOK', 'TURING', 'UNIVERSE', 'GAMES', 'VIRUS',
  'WARCRAFT', 'WHATSAPP', 'YOUTUBE', 'ZELDA', 'ANATOMY', 'ATHLETICS',
  'BACTERIA', 'BOTANY', 'DANCE', 'ELECTRONICS', 'SPACE', 'EVOLUTION',
  'PHOTOGRAPHY', 'GEOGRAPHY', 'GITHUB', 'HIPHOP', 'HISTORY', 'INNOVATION',
  'GARDENING', 'KARATE', 'LANGUAGE', 'LITERATURE', 'MAGIC', 'MATRIX', 'MUSIC',
  'SWIMMING', 'NEUROLOGY', 'ROBOTICS', 'HEALTH', 'TRIVIA', 'TRAVEL', 'NARUTO',
  'ONEPIECE', 'BLEACH', 'POKEMON', 'DIGIMON', 'PAINTING', 'SCULPTURE',
  'PORTRAIT', 'LANDSCAPE', 'CRAFTWORK', 'FORTNITE', 'MINECRAFT', 'ROBLOX',
  'TERRARIA', 'VALORANT', 'COUNTERSTRIKE', 'AUSTRALIA', 'ARGENTINA', 'CANADA',
  'FRANCE', 'GERMANY', 'ITALY', 'JAPAN', 'CHINA', 'BRAZIL', 'PORTUGAL',
  'SWEDEN', 'NORWAY', 'EGYPT', 'NIGERIA', 'CHILE', 'PERU', 'MEXICO', 'IRELAND',
  'INFLATION', 'PRODUCT', 'CONSUMER', 'CURRENCY', 'BANKING', 'FINANCE',
  'BUSINESS', 'EXPORT', 'IMPORT', 'DEMAND', 'SUPPLY', 'INVESTMENT', 'GROWTH',
  'DEBT', 'PROFIT', 'SALARY', 'MARKETING', 'CAPITAL', 'SAVINGS', 'COMPANY',
  'CONTRACT', 'INDUSTRY', 'SUPPLIER', 'FOOTBALL', 'STADIUM', 'GOALKEEPER',
  'TROPICAL', 'NEBULA', 'ANDROMEDA', 'JUNGLE', 'SATELLITE', 'COLOSSEUM',
  'AMAZON', 'CAMEL', 'MOON', 'COMET', 'ORION', 'JUPITER', 'RAINBOW', 'ELEPHANT',
  'GALAXY', 'ATLANTIC', 'MOUNTAIN', 'ZEBRA', 'TIGER', 'METEORITE', 'LEOPARD',
  'MARS', 'VENUS', 'EIFFELTOWER', 'SINGAPORE', 'GLACIER', 'RIVER', 'CAVE',
  'LEMON', 'ORANGE', 'CROCODILE', 'PENGUIN', 'TURTLE', 'GIRAFFE', 'WALLABY',
  'BAT', 'SAVANNA', 'RUBY', 'EMERALD', 'ASTEROID', 'STAR', 'PLANET', 'COMPUTER',
  'INTERNET', 'ROBOT', 'NASA', 'NEPTUNE', 'MERCURY', 'PLUTO', 'BLACKHOLE',
  'CONSTELLATION', 'GUITAR', 'PIANO', 'CONCERT', 'COMPOSER', 'SOUND', 'FACEBOOK',
  'INSTAGRAM', 'TWITTER', 'SPOTIFY', 'NETFLIX', 'DISNEY', 'TWITCH', 'REDDIT',
  'TELEGRAM', 'SNAPCHAT', 'PLAYLIST', 'TAYLORSWIFT', 'ARIANAGRANDE', 'BILLIEEILISH',
  'HARRYSTYLES', 'RIHANNA', 'ADELE', 'TOMHANKS', 'BRADPITT', 'STARWARS',
  'HARRYPOTTER', 'THEMATRIX', 'FROZEN', 'TOYSTORY', 'AVENGERS', 'IRONMAN',
  'SPIDERMAN', 'BATMAN', 'SUPERMAN', 'BREAKINGBAD', 'STRANGERTHINGS', 'THEOFFICE'
];

const DIRECTIONS = [
  { name: 'horizontal', row: 0, col: 1 },
  { name: 'vertical', row: 1, col: 0 },
  { name: 'diagonal right', row: 1, col: 1 },
  { name: 'diagonal left', row: 1, col: -1 }
];

const CELL_LABELS = ['⓿', '❶', '❷', '❸', '❹', '❺', '❻', '❼', '❽', '❾', '❿', '⓫', '⓬', '⓭', '⓮', '⓯'];
const CIRCLED_LETTERS = 'ⒶⒷⒸⒹⒺⒻⒼⒽⒾⒿⓀⓁⓂⓃⓄⓅⓆⓇⓈⓉⓊⓋⓌⓍⓎⓏ';

function createPuzzle() {
  const word = WORDS[Math.floor(Math.random() * WORDS.length)];
  const direction = DIRECTIONS[Math.floor(Math.random() * DIRECTIONS.length)];
  const starts = [];

  for (let row = 0; row < BOARD_SIZE; row++) {
    for (let col = 0; col < BOARD_SIZE; col++) {
      const endRow = row + direction.row * (word.length - 1);
      const endCol = col + direction.col * (word.length - 1);
      if (endRow >= 0 && endRow < BOARD_SIZE && endCol >= 0 && endCol < BOARD_SIZE) {
        starts.push({ row, col });
      }
    }
  }

  const start = starts[Math.floor(Math.random() * starts.length)];
  const grid = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(''));
  for (let i = 0; i < word.length; i++) {
    grid[start.row + direction.row * i][start.col + direction.col * i] = word[i];
  }

  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const displayGrid = grid.map(row => row.map(letter => {
    const value = letter || alphabet[Math.floor(Math.random() * alphabet.length)];
    return CIRCLED_LETTERS[value.charCodeAt(0) - 65];
  }));
  const boardLines = [
    `      ${CELL_LABELS.join(' ')}`,
    ...displayGrid.map((row, index) => `${CELL_LABELS[index]}  ${row.join(' ')}`)
  ];

  return { word, direction: direction.name, row: start.row, col: start.col, boardLines };
}

function parseCoordinates(args) {
  const input = args.join(' ').trim();
  let match = input.match(/^(\d{1,2})\s*[, :/-]\s*(\d{1,2})$/);
  if (match) return { row: Number(match[1]), col: Number(match[2]) };

  // Keep the original compact two-digit input (for example, 28 means row 2, column 8).
  if (/^\d{2}$/.test(input)) {
    return { row: Number(input[0]), col: Number(input[1]) };
  }
  return null;
}

function clearSession(chatId, session) {
  clearTimeout(session.reminderTimer);
  clearTimeout(session.expiryTimer);
  if (sessions.get(chatId) === session) sessions.delete(chatId);
}

async function send(ctx, title, lines) {
  const { socket, from, msg, footer } = ctx;
  await socket.sendMessage(from, {
    text: redDragon(title, lines, footer)
  }, { quoted: msg });
}

module.exports = {
  commands: [
    'buscarpalabra', 'sopa', 'soup', 'wordsearch', 'wordfind',
    'spdeletras', 'spletras', 'sppalabras', 'spalabras', 'spdepalabras'
  ],

  async run(ctx) {
    const { socket, from, msg, args = [], prefix = '.' } = ctx;
    const sender = msg?.key?.participant || msg?.key?.remoteJid || from;
    let session = sessions.get(from);

    if (!session) {
      const puzzle = createPuzzle();
      session = {
        ...puzzle,
        player: sender,
        attempts: MAX_ATTEMPTS,
        reminderTimer: null,
        expiryTimer: null
      };
      sessions.set(from, session);

      session.reminderTimer = setTimeout(async () => {
        if (sessions.get(from) !== session) return;
        try {
          await socket.sendMessage(from, {
            text: redDragon('WORD SEARCH', ['One minute remains in this round.'], ctx.footer)
          });
        } catch (_) {}
      }, REMINDER_MS);
      session.reminderTimer.unref?.();

      session.expiryTimer = setTimeout(async () => {
        if (sessions.get(from) !== session) return;
        clearSession(from, session);
        try {
          await socket.sendMessage(from, {
            text: redDragon('WORD SEARCH — TIME UP', [
              `The word was ${session.word}.`,
              `It began at row ${session.row}, column ${session.col}, facing ${session.direction}.`
            ], ctx.footer)
          });
        } catch (_) {}
      }, ROUND_MS);
      session.expiryTimer.unref?.();

      await send(ctx, 'WORD SEARCH', [
        `Find the starting cell for: *${session.word}*`,
        `You have three minutes and ${MAX_ATTEMPTS} attempts. Rows and columns are numbered 0–15.`,
        `Reply with two digits (for example, \`${prefix}sopa 28\` means row 2, column 8), or use two numbers such as \`${prefix}sopa 2 8\`.`,
        ...session.boardLines
      ]);
      return;
    }

    if (session.player !== sender) {
      await send(ctx, 'WORD SEARCH', ['A round is already in progress in this chat. Please wait for it to finish before starting another.']);
      return;
    }

    if (!args.length) {
      await send(ctx, 'WORD SEARCH', [
        `Find the starting cell for: *${session.word}*`,
        `Attempts remaining: ${session.attempts}. Enter row and column from 0 to 15.`,
        `Example: \`${prefix}sopa 2 8\``,
        ...session.boardLines
      ]);
      return;
    }

    const guess = parseCoordinates(args);
    if (!guess || guess.row < 0 || guess.row >= BOARD_SIZE || guess.col < 0 || guess.col >= BOARD_SIZE) {
      await send(ctx, 'WORD SEARCH', [
        'Enter a valid row and column from 0 to 15.',
        `Example: \`${prefix}sopa 2 8\``
      ]);
      return;
    }

    if (guess.row === session.row && guess.col === session.col) {
      clearSession(from, session);
      await send(ctx, 'WORD SEARCH — SOLVED', [
        `Correct! You found *${session.word}* facing ${session.direction}, starting at row ${session.row}, column ${session.col}.`
      ]);
      return;
    }

    session.attempts--;
    if (session.attempts <= 0) {
      clearSession(from, session);
      await send(ctx, 'WORD SEARCH — ROUND OVER', [
        'You used all three attempts.',
        `The word *${session.word}* started at row ${session.row}, column ${session.col}, facing ${session.direction}.`
      ]);
      return;
    }

    await send(ctx, 'WORD SEARCH', [
      `That is not the starting cell. Attempts remaining: ${session.attempts}.`,
      ...(session.attempts === 1 ? [`Hint: the word runs ${session.direction}.`] : []),
      ...session.boardLines
    ]);
  }
};
