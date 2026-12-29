'use strict';

const { redDragon } = require('../../lib/response-style');

const compliments = [
  'Your smile could brighten an entire room.',
  'You have the kind of energy that makes a good day even better.',
  'If kindness were a superpower, you would be a hero.',
  'You make ordinary moments feel special.',
  'You are proof that a great personality is always in style.',
  'Your laugh is one of the best sounds around.'
];

const jokes = [
  'Why did the scarecrow win an award? Because he was outstanding in his field.',
  'What do you call a bear with no teeth? A gummy bear.',
  'Why did the bicycle fall over? It was two-tired.',
  'What do you call a sleeping bull? A bulldozer.',
  'Why did the computer go to the doctor? It had a virus.',
  'What did one wall say to the other? I will meet you at the corner.'
];

// Keep dares light, optional, and safe: no unwanted contact, private images,
// dangerous stunts, public embarrassment, or pressure to disclose information.
const dares = [
  'Hum the tune of a song and let the group guess it.',
  'Tell a short, silly story using three words chosen by the group.',
  'Make up a two-line poem about your favourite snack.',
  'Do your best impression of a friendly cartoon character.',
  'Name five things you can see without moving from your seat.',
  'Give someone in the group a sincere, appropriate compliment.',
  'Invent a new holiday and explain how people would celebrate it.',
  'Try to say a tongue twister three times slowly.'
];

const truths = [
  'What small thing always makes you smile?',
  'What is a skill you would like to learn?',
  'What is your favourite way to spend a relaxing day?',
  'Which book, film, or song would you happily revisit?',
  'What is something kind someone did for you recently?',
  'If you could visit any place for a day, where would you go?',
  'What is a harmless habit you find funny about yourself?',
  'What is one goal you are looking forward to?'
];

const quotes = [
  { author: 'John Maxwell', text: 'Sometimes you win, and sometimes you learn.' },
  { author: 'Paulo Coelho', text: 'Measure your wealth by what you would never trade for money.' },
  { author: 'Anonymous', text: 'Asking forgiveness is wise; forgiving is noble; forgiving yourself is wisdom.' },
  { author: 'Turkish proverb', text: 'Those who seek a friend without flaws will have no friends.' },
  { author: 'Scottish proverb', text: 'A smile costs less than electricity and gives more light.' },
  { author: 'Henry Ford', text: 'Do not find fault; find a remedy.' },
  { author: 'William George Ward', text: 'The pessimist complains about the wind; the optimist expects it to change; the realist adjusts the sails.' },
  { author: 'Mother Teresa', text: 'What we do may feel like a drop in the ocean, but the ocean would be smaller without it.' },
  { author: 'Francis Bacon', text: 'Hope is a good breakfast, but a poor supper.' },
  { author: 'Nelson Mandela', text: 'It always seems impossible until it is done.' }
];

function pickRandom(items) {
  return items[Math.floor(Math.random() * items.length)];
}

module.exports = {
  // `reto2` and `verdad2` avoid overlapping the existing truth/dare game family.
  commands: ['piropo', 'chiste', 'reto2', 'verdad2', 'frases'],
  async run(ctx) {
    const { socket, from, msg, command, args = [], footer } = ctx;
    let title;
    let lines;

    switch (command) {
      case 'piropo':
        title = 'COMPLIMENT';
        lines = [pickRandom(compliments)];
        break;
      case 'chiste':
        title = 'JOKE';
        lines = [pickRandom(jokes)];
        break;
      case 'reto2':
        title = 'SAFE DARE';
        lines = [pickRandom(dares), 'Participation is optional; feel free to pass.'];
        break;
      case 'verdad2':
        title = 'TRUTH';
        lines = [pickRandom(truths), 'You may skip any question.'];
        break;
      case 'frases': {
        const input = args[0];
        if (input === undefined) {
          title = 'QUOTES';
          lines = ['Choose a number from 1 to 10.', `Example: ${ctx.prefix || '.'}frases 1`];
          break;
        }
        const index = Number(input);
        if (!Number.isInteger(index) || index < 1 || index > quotes.length) {
          title = 'QUOTES';
          lines = ['Choose a whole number from 1 to 10.'];
          break;
        }
        const quote = quotes[index - 1];
        title = `QUOTE ${index}`;
        lines = [`“${quote.text}”`, `— ${quote.author}`];
        break;
      }
      default:
        return;
    }

    await socket.sendMessage(from, {
      text: redDragon(title, lines, footer)
    }, { quoted: msg });
  }
};
