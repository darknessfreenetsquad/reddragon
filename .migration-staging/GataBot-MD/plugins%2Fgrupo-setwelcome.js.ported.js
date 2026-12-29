'use strict';

const { redDragon } = require('../../lib/response-style');
const groupConfig = require('../../lib');

module.exports = {
  commands: ['setwelcome', 'bienvenida'],

  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;

    if (!ctx.isGroup) {
      await socket.sendMessage(from, {
        text: redDragon('WELCOME MESSAGE', ['This command only works inside a group.'], footer)
      }, { quoted: msg });
      return;
    }

    if (!ctx.isOwner && !ctx.isGroupAdmin) {
      await socket.sendMessage(from, {
        text: redDragon('WELCOME MESSAGE', ['Only a group admin or the bot owner can change this message.'], footer)
      }, { quoted: msg });
      return;
    }

    if (!ctx.isBotAdmin) {
      await socket.sendMessage(from, {
        text: redDragon('WELCOME MESSAGE', ['The bot must be a group admin before this setting can be changed.'], footer)
      }, { quoted: msg });
      return;
    }

    const welcomeText = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
    if (!welcomeText) {
      await socket.sendMessage(from, {
        text: redDragon('WELCOME MESSAGE', [
          `Usage: ${ctx.prefix || '.'}setwelcome <message>`,
          'The existing welcome message will not be changed unless you provide a new one.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    if (typeof groupConfig.isWelcomeOn !== 'function' || typeof groupConfig.addWelcome !== 'function') {
      await socket.sendMessage(from, {
        text: redDragon('WELCOME MESSAGE', ['Welcome-message storage is unavailable; no setting was changed.'], footer)
      }, { quoted: msg });
      return;
    }

    try {
      // Preserve whether welcome announcements are enabled while updating only the message.
      const enabled = await groupConfig.isWelcomeOn(from);
      const saved = await groupConfig.addWelcome(from, enabled, welcomeText);
      if (!saved) throw new Error('The welcome message could not be saved.');

      await socket.sendMessage(from, {
        text: redDragon('WELCOME MESSAGE UPDATED', ['The group welcome message has been saved.'], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[SETWELCOME] Could not save the group welcome message:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('WELCOME MESSAGE', ['Could not save the welcome message. Please try again later.'], footer)
      }, { quoted: msg });
    }
  }
};
