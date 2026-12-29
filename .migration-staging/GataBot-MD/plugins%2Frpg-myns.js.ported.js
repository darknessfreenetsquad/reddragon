'use strict';

const { createHash } = require('crypto');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['myns', 'ceksn'],

  async run({ socket, from, msg, prefix, footer }) {
    const sender = msg?.sender || msg?.key?.participant || msg?.key?.remoteJid || from;
    if (!sender || !from) return;

    const serial = createHash('md5').update(String(sender)).digest('hex').slice(0, 6);
    const response = redDragon('YOUR SERIAL NUMBER', [`\`${serial}\``], footer);

    await socket.sendMessage(from, { text: response }, { quoted: msg });
  }
};
