'use strict';

const { redDragon } = require('../../lib/response-style');

module.exports = {
  commands: ['poll3', 'encuesta', 'crearencuesta', 'startpoll', 'encuestas', 'polls'],

  async run(ctx) {
    const { socket, from, msg, args, prefix = '.', footer } = ctx;
    const parts = (Array.isArray(args) ? args.join(' ') : String(args || ''))
      .split('|')
      .map(value => value.trim());
    const question = parts.shift() || '';
    const options = [...new Set(parts.filter(Boolean))];
    const usage = `Usage: ${prefix}poll3 Question|Option 1|Option 2`;

    if (!question || options.length < 2 || options.length > 12) {
      await socket.sendMessage(from, {
        text: redDragon('POLL', [
          'Create a WhatsApp poll with 2 to 12 unique options.',
          usage,
          `Example: ${prefix}poll3 Best music genre?|Amapiano|Hip hop|Gqom`
        ], footer)
      }, { quoted: msg });
      return;
    }

    const creator = String(msg?.pushName || 'a member').replace(/[\r\n]+/g, ' ').trim();
    const pollName = `POLL CREATED BY: ${creator}\n\n${question}`.slice(0, 250);

    try {
      await socket.sendMessage(from, {
        poll: {
          name: pollName,
          values: options.map(option => option.slice(0, 100)),
          selectableCount: 1
        }
      }, { quoted: msg });
    } catch (error) {
      console.error('[POLL3] Poll creation failed:', error);
      await socket.sendMessage(from, {
        text: redDragon('POLL ERROR', ['WhatsApp could not create this poll. Please try again.'], footer)
      }, { quoted: msg });
    }
  }
};
