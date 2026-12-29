'use strict';

const { redDragon } = require('../../../lib/response-style');

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

module.exports = {
  commands: ['restart', 'reiniciar'],

  async run({ socket, from, msg, prefix, isOwner }) {
    if (!isOwner) {
      return socket.sendMessage(from, {
        text: redDragon('Access denied', ['This command is restricted to the bot owner.'])
      }, { quoted: msg });
    }

    // Require an IPC-managed process so an external supervisor can restore service.
    if (typeof process.send !== 'function') {
      return socket.sendMessage(from, {
        text: redDragon('Restart unavailable', [
          'This process has no IPC supervisor. Start the bot with a process manager before using this command.'
        ])
      }, { quoted: msg });
    }

    await socket.sendMessage(from, {
      text: redDragon('Restarting', [
        'The bot process will exit shortly; its process supervisor must start it again.'
      ])
    }, { quoted: msg });

    await wait(2000);
    process.exit(0);
  }
};
