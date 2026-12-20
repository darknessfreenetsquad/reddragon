'use strict';

const { redDragon } = require('../lib/response-style');
const READ_MORE = String.fromCharCode(8206).repeat(4001);

module.exports = {
  commands: ['readmore', 'leermas'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const input = args.join(' ').trim();
    if (!input) {
      await socket.sendMessage(from, { text: redDragon('READ MORE FORMATTER', ['Usage: .readmore visible text|hidden text', 'Example: .readmore Tap to read|Here is the hidden part'], footer) }, { quoted: msg });
      return;
    }
    const split = input.indexOf('|');
    if (split < 0 || !input.slice(0, split).trim() || !input.slice(split + 1).trim()) {
      await socket.sendMessage(from, { text: redDragon('READ MORE FORMATTER', ['Separate the visible and hidden text with |'], footer) }, { quoted: msg });
      return;
    }
    const visible = input.slice(0, split).trim();
    const hidden = input.slice(split + 1).trim();
    if (visible.length + hidden.length > 60000) {
      await socket.sendMessage(from, { text: redDragon('TEXT TOO LONG', ['Keep the combined message under 60,000 characters.'], footer) }, { quoted: msg });
      return;
    }
    await socket.sendMessage(from, { text: visible + READ_MORE + hidden }, { quoted: msg });
  }
};
