'use strict';

const { redDragon } = require('../lib/response-style');

const READ_MORE_MARK = String.fromCharCode(0x200e).repeat(4001);

function insertReadMoreEverySixWords(text) {
  const words = text.split(' ');
  const chunks = [];

  for (let index = 0; index < words.length; index += 6) {
    chunks.push(words.slice(index, index + 6).join(' '));
  }

  return chunks.join(` ${READ_MORE_MARK} `);
}

function formatSide(text) {
  return text.split(' ').length > 6 ? insertReadMoreEverySixWords(text) : text;
}

module.exports = {
  commands: ['leermas', 'readmore'],
  async run(ctx) {
    const { socket, from, msg, args, prefix, footer } = ctx;
    const input = Array.isArray(args) ? args.join(' ').trim() : '';

    if (!input) {
      await socket.sendMessage(from, {
        text: redDragon('READ MORE', [`Usage: ${prefix || '.'}readmore first text|second text`], footer)
      }, { quoted: msg });
      return;
    }

    const [left = '', right = ''] = input.split('|', 2);
    const message = `${formatSide(left)}${READ_MORE_MARK}${formatSide(right)}`;

    // Keep the original plain-text payload intact so WhatsApp's read-more marker works.
    await socket.sendMessage(from, { text: message }, { quoted: msg });
  }
};
