'use strict';

const path = require('path');
const { redDragon } = require(path.resolve(process.cwd(), 'lib/response-style'));

module.exports = {
  commands: ['setbiobot', 'setbotbio'],

  async run(ctx) {
    const { socket, from, msg, args, prefix = '.', footer = '', isOwner } = ctx;

    if (!isOwner) {
      return socket.sendMessage(from, {
        text: redDragon('Owner only', ['This command is restricted to the bot owner.'], footer)
      }, { quoted: msg });
    }

    const status = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
    if (!status) {
      return socket.sendMessage(from, {
        text: redDragon('Missing status text', [`Usage: ${prefix}setbiobot <text>`], footer)
      }, { quoted: msg });
    }

    try {
      await socket.updateProfileStatus(status);
      return socket.sendMessage(from, {
        text: redDragon('Bot profile updated', ['The status was changed successfully.'], footer)
      }, { quoted: msg });
    } catch (error) {
      return socket.sendMessage(from, {
        text: redDragon('Profile update failed', ['The bot status could not be changed.'], footer)
      }, { quoted: msg });
    }
  }
};
