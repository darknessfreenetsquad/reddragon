'use strict';

const { redDragon } = require('../lib/response-style');
const groupData = require('../lib');

module.exports = {
  commands: ['setbye', 'despedida'],
  async run(ctx) {
    const { socket, from, msg, args, footer, isOwner, isGroup, isGroupAdmin } = ctx;

    if (!isGroup) {
      await socket.sendMessage(from, {
        text: redDragon('GOODBYE MESSAGE', [
          'This command only works inside a WhatsApp group.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    if (!isOwner && !isGroupAdmin) {
      await socket.sendMessage(from, {
        text: redDragon('GOODBYE MESSAGE', [
          'Only a group admin or the bot owner can change this message.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    const message = args.join(' ').trim();
    if (!message) {
      await socket.sendMessage(from, {
        text: redDragon('GOODBYE MESSAGE', [
          'Provide the message to use when a member leaves.',
          `Usage: ${ctx.prefix || '.'}setbye <message>`
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const saved = await groupData.addGoodbye(from, true, message);
      if (!saved) throw new Error('The group setting could not be saved.');

      await socket.sendMessage(from, {
        text: redDragon('GOODBYE MESSAGE UPDATED', [
          'The goodbye message is saved and enabled for this group.',
          message
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[SETBYE] Could not save the group goodbye message:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('GOODBYE MESSAGE ERROR', [
          'The message could not be saved. Please try again later.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
