'use strict';

const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['poll'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const parts = args.join(' ').split(';').map(value => value.trim()).filter(Boolean);
    const question = parts.shift();
    const options = [...new Set(parts)];

    if (!question || options.length < 2 || options.length > 12) {
      await socket.sendMessage(from, {
        text: redDragon('POLL', [
          'Create a WhatsApp poll with 2 to 12 unique options.',
          'Usage: .poll Question;Option 1;Option 2',
          'Example: .poll Best music genre?;Amapiano;Hip hop;Gqom'
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      await socket.sendMessage(from, {
        poll: { name: question.slice(0, 250), values: options.map(option => option.slice(0, 100)), selectableCount: 1 }
      }, { quoted: msg });
    } catch (error) {
      console.error('RedDragon poll error:', error);
      await socket.sendMessage(from, {
        text: redDragon('POLL ERROR', ['WhatsApp could not create this poll. Please try again.'], footer)
      }, { quoted: msg });
    }
  }
};
