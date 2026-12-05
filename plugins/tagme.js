'use strict';

const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['tagme', 'tag'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    const sender = msg?.key?.participant || msg?.key?.remoteJid;
    if (!sender) {
      await socket.sendMessage(from, {
        text: redDragon('TAG ME', ['Could not identify your WhatsApp account.'], footer)
      }, { quoted: msg });
      return;
    }
    const number = sender.split('@')[0].split(':')[0];
    await socket.sendMessage(from, {
      text: redDragon('TAG ME', [`@\u200b${number}`], footer),
      mentions: [sender]
    }, { quoted: msg });
  }
};
