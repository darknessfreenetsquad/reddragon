'use strict';

const { redDragon } = require('../lib/response-style');

const words = [
  'cat', 'dog', 'elephant', 'tiger', 'whale', 'butterfly', 'turtle', 'rabbit',
  'frog', 'octopus', 'squirrel', 'giraffe', 'crocodile', 'penguin', 'dolphin',
  'snake', 'hamster', 'mosquito', 'bee', 'television', 'computer', 'music',
  'economy', 'electronics', 'facebook', 'whatsapp', 'instagram', 'tiktok',
  'president', 'robot', 'movies', 'kitten', 'dragon'
];

const maxAttempts = 6;
const games = new Map();

function chooseWord() {
  return words[Math.floor(Math.random() * words.length)];
}

function hideWord(word, guessedLetters) {
  return [...word].map(letter => guessedLetters.includes(letter) ? letter : '_').join(' ');
}

function drawHangman(attempts) {
  return [
    ' ____',
    ' |  |',
    attempts < 6 ? ' |  😵' : ' |',
    attempts < 5 ? ' |  /' : attempts < 4 ? ' |  /|' : attempts < 3 ? ' |  /|\\' : ' |',
    attempts < 2 ? ' |   /' : attempts < 1 ? ' |   / \\' : ' |',
    '_|_'
  ].join('\n');
}

function send(ctx, title, lines) {
  const text = redDragon(title, lines);
  return ctx.socket.sendMessage(ctx.from, { text }, { quoted: ctx.msg });
}

function addExperience(from, amount) {
  const user = global.db?.data?.users?.[from];
  if (!user) return false;
  user.exp = (Number(user.exp) || 0) + amount;
  return true;
}

module.exports = {
  commands: ['ahorcado'],

  async run(ctx) {
    const sender = ctx.from;
    if (!sender) return;

    const input = Array.isArray(ctx.args) ? ctx.args.join(' ').trim().toLowerCase() : '';
    let game = games.get(sender);

    if (!game) {
      game = { word: chooseWord(), guessedLetters: [], attempts: maxAttempts };
      games.set(sender, game);
      return send(ctx, 'HANGMAN', [
        'Guess the hidden word:',
        hideWord(game.word, game.guessedLetters),
        '',
        `Attempts remaining: *${game.attempts}*`,
        `Send one letter with *${ctx.prefix || '.'}ahorcado <letter>* to make a guess.`
      ]);
    }

    if (!/^[a-z]$/.test(input)) {
      return send(ctx, 'HANGMAN', [
        `Enter exactly one letter, for example *${ctx.prefix || '.'}ahorcado e*.`,
        `Attempts remaining: *${game.attempts}*`
      ]);
    }

    if (!game.guessedLetters.includes(input)) {
      game.guessedLetters.push(input);
      if (!game.word.includes(input)) game.attempts -= 1;
    }

    const maskedWord = hideWord(game.word, game.guessedLetters);
    const won = !maskedWord.includes('_');
    const lost = game.attempts === 0;

    if (won) {
      games.delete(sender);
      const reward = game.word.length >= 8
        ? Math.floor(Math.random() * 6500)
        : Math.floor(Math.random() * 350);
      const receivedReward = addExperience(sender, reward);
      return send(ctx, 'YOU WIN!', [
        `The word was: *"${game.word}"*`,
        receivedReward ? `You earned: *${reward} EXP*` : 'Great job solving the word!',
        '',
        '▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬'
      ]);
    }

    if (lost) {
      games.delete(sender);
      return send(ctx, 'GAME OVER', [
        `The word was: *"${game.word}"*`,
        drawHangman(game.attempts),
        '▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬'
      ]);
    }

    const wrongLetters = game.guessedLetters.filter(letter => !game.word.includes(letter));
    return send(ctx, 'HANGMAN', [
      drawHangman(game.attempts),
      '',
      `Progress: ${maskedWord}`,
      `Attempts remaining: *${game.attempts}*`,
      `Incorrect letters used: ${wrongLetters.join(', ') || 'None'}`,
      `Guess again with *${ctx.prefix || '.'}ahorcado <letter>*.`,
      '▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬'
    ]);
  }
};
