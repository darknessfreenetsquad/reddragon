'use strict';

const crypto = require('crypto');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['dice', 'flip', 'choose'],
  async run(ctx) {
    const { socket, from, msg, command, args = [], footer } = ctx;
    if (command === 'dice') {
      const sides = Number(args[0] || 6);
      if (!Number.isInteger(sides) || sides < 2 || sides > 100) {
        await socket.sendMessage(from, { text: redDragon('DICE ROLL', ['Usage: .dice [sides]', 'Example: .dice 20', 'Choose between 2 and 100 sides.'], footer) }, { quoted: msg });
        return;
      }
      const result = crypto.randomInt(1, sides + 1);
      await socket.sendMessage(from, { text: redDragon('DICE ROLL 🎲', ['Sides: ' + sides, 'Result: ' + result], footer) }, { quoted: msg });
      return;
    }
    if (command === 'flip') {
      const result = crypto.randomInt(0, 2) ? 'Heads' : 'Tails';
      await socket.sendMessage(from, { text: redDragon('COIN FLIP 🪙', ['Result: ' + result], footer) }, { quoted: msg });
      return;
    }
    const choices = args.join(' ').split('|').map(item => item.trim()).filter(Boolean);
    if (choices.length < 2 || choices.length > 20) {
      await socket.sendMessage(from, { text: redDragon('RANDOM CHOICE', ['Usage: .choose <option 1> | <option 2> | ...', 'Example: .choose Pizza | Burger | KFC', 'Provide 2 to 20 options.'], footer) }, { quoted: msg });
      return;
    }
    const selected = choices[crypto.randomInt(0, choices.length)];
    await socket.sendMessage(from, { text: redDragon('RANDOM CHOICE 🎯', ['Options: ' + choices.join(' • '), 'RedDragon chooses: ' + selected], footer) }, { quoted: msg });
  }
};
