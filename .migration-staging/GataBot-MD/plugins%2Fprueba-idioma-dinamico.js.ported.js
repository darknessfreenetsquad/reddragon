'use strict';

const { redDragon } = require('../../lib/response-style');

module.exports = {
  commands: ['prueba39'],

  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    const language = 'es';

    await socket.sendMessage(from, {
      text: redDragon('LANGUAGE TEST', [
        `Configured language: Spanish (${language}).`
      ], footer)
    }, { quoted: msg });
  }
};
