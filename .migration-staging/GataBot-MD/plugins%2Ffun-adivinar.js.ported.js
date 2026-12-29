'use strict';

// Adapted from GataBot-MD/plugins/fun-adivinar.js.
// The target loader invokes command handlers only, so answers are submitted with
// .answer / .guess rather than through a global before-message hook.
const { redDragon } = require('../../lib/response-style');

const ROUND_TIMEOUT_MS = 60_000;
const TRIVIA_TIMEOUT_MS = 20_000;
const ROUND_POINTS = 500;
const SIMILARITY_THRESHOLD = 0.72;
const activeGames = new Map();
const scores = new Map();

const questionSets = {
  riddle: [
    { question: 'What has keys but cannot open locks?', response: 'piano' },
    { question: 'What gets wetter as it dries?', response: 'towel' },
    { question: 'What has a face and two hands but no arms or legs?', response: 'clock' },
    { question: 'What can travel around the world while staying in one corner?', response: 'stamp' }
  ],
  movie: [
    { question: 'Guess the movie from the emojis: 🧙‍♂️💍🌋', response: 'The Lord of the Rings' },
    { question: 'Guess the movie from the emojis: 🦁👑🌅', response: 'The Lion King' },
    { question: 'Guess the movie from the emojis: 🚢🧊💔', response: 'Titanic' },
    { question: 'Guess the movie from the emojis: 🧸🤠🚀', response: 'Toy Story' }
  ],
  trivia: [
    { question: 'Which planet is known as the Red Planet?\n\nA) Venus\n\nB) Mars\n\nC) Jupiter', response: 'b' },
    { question: 'How many sides does a hexagon have?\n\nA) Five\n\nB) Six\n\nC) Seven', response: 'b' },
    { question: 'Which ocean is the largest?\n\nA) Atlantic\n\nB) Indian\n\nC) Pacific', response: 'c' },
    { question: 'What is the chemical symbol for gold?\n\nA) Ag\n\nB) Au\n\nC) Fe', response: 'b' }
  ]
};

const commandTypes = {
  acertijo: 'riddle', acert: 'riddle', adivinanza: 'riddle', tekateki: 'riddle',
  advpe: 'movie', adv: 'movie', peliculas: 'movie', pelicula: 'movie',
  trivia: 'trivia', triviador: 'trivia'
};

function normalize(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function similarity(left, right) {
  const a = normalize(left).slice(0, 200);
  const b = normalize(right).slice(0, 200);
  if (!a || !b) return 0;
  if (a === b) return 1;

  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let row = 1; row <= a.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= b.length; column += 1) {
      current[column] = Math.min(
        current[column - 1] + 1,
        previous[column] + 1,
        previous[column - 1] + (a[row - 1] === b[column - 1] ? 0 : 1)
      );
    }
    previous = current;
  }
  return 1 - previous[b.length] / Math.max(a.length, b.length);
}

function chooseQuestion(type) {
  const choices = questionSets[type];
  return choices[Math.floor(Math.random() * choices.length)];
}

function send(socket, from, msg, title, lines) {
  return socket.sendMessage(
    from,
    { text: redDragon(title, lines) },
    msg ? { quoted: msg } : undefined
  );
}

module.exports = {
  commands: [
    'acertijo', 'acert', 'adivinanza', 'tekateki',
    'advpe', 'adv', 'peliculas', 'pelicula', 'trivia', 'triviador',
    'answer', 'guess', 'score'
  ],

  async run(ctx) {
    const { socket, from, msg, command, args = [], sender, prefix = '.' } = ctx;
    const current = activeGames.get(from);

    if (command === 'score') {
      const score = scores.get(sender) || 0;
      await send(socket, from, msg, 'GAME SCORE', [
        `Your session score: ${score} points.`,
        'Scores are kept in memory and reset when the bot restarts.'
      ]);
      return;
    }

    if (command === 'answer' || command === 'guess') {
      if (!current) {
        await send(socket, from, msg, 'GUESSING GAME', [
          `There is no active round in this chat. Start one with ${prefix}acertijo, ${prefix}pelicula, or ${prefix}trivia.`
        ]);
        return;
      }

      const submitted = args.join(' ').trim();
      if (!submitted) {
        await send(socket, from, msg, 'SUBMIT AN ANSWER', [
          `Reply with ${prefix}answer <your answer> or ${prefix}guess <your answer>.`
        ]);
        return;
      }

      const correctAnswer = normalize(current.question.response);
      const userAnswer = normalize(submitted.slice(0, 200));
      if (userAnswer === correctAnswer) {
        clearTimeout(current.timeout);
        activeGames.delete(from);
        scores.set(sender, (scores.get(sender) || 0) + ROUND_POINTS);
        await send(socket, from, msg, 'CORRECT!', [
          `You earned +${ROUND_POINTS} game points.`,
          `Your session total is ${scores.get(sender)} points.`
        ]);
      } else if (similarity(userAnswer, correctAnswer) >= SIMILARITY_THRESHOLD) {
        await send(socket, from, msg, 'VERY CLOSE!', ['That answer is very similar. Try again.']);
      } else {
        await send(socket, from, msg, 'NOT QUITE', ['That is not the answer. Try again.']);
      }
      return;
    }

    if (current) {
      await send(socket, from, msg, 'ROUND IN PROGRESS', [
        'There is already an unanswered round in this chat.',
        `Submit your answer with ${prefix}answer <your answer>.`
      ]);
      return;
    }

    const type = commandTypes[command];
    if (!type) return;

    const question = chooseQuestion(type);
    const duration = type === 'trivia' ? TRIVIA_TIMEOUT_MS : ROUND_TIMEOUT_MS;
    const questionMessage = await send(socket, from, msg, type.toUpperCase(), [
      question.question,
      '',
      `Time limit: ${duration / 1000} seconds`,
      `Reward: +${ROUND_POINTS} game points`,
      '',
      `Answer with ${prefix}answer <your answer>.`
    ]);

    const state = { type, question, questionMessage, timeout: null };
    state.timeout = setTimeout(async () => {
      if (activeGames.get(from) !== state) return;
      activeGames.delete(from);
      try {
        await send(socket, from, questionMessage, 'TIME IS UP', [`The answer was: ${question.response}`]);
      } catch (error) {
        console.error('Could not send guessing-game timeout:', error.message);
      }
    }, duration);
    state.timeout.unref?.();
    activeGames.set(from, state);
  }
};
