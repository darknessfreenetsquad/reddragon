'use strict';

const { redDragon } = require('../lib/response-style');
const { isGroupWelcomeEnabled, setGroupWelcomeEnabled } = require('../lib/welcome');

module.exports = {
  commands: ['welcome'],
  async run(ctx) {
    const { socket, from, msg, args = [], footer, isOwner, isGroupAdmin, getUserConfig, setUserConfig } = ctx;
    if (!ctx.isGroup && !String(from || '').endsWith('@g.us')) {
      await socket.sendMessage(from, {
        text: redDragon('GROUP WELCOME', ['This command only works inside a group.'], footer)
      }, { quoted: msg });
      return;
    }
    if (!isOwner && !isGroupAdmin) {
      await socket.sendMessage(from, {
        text: redDragon('GROUP WELCOME', ['Only group admins or the bot owner can change this setting.'], footer)
      }, { quoted: msg });
      return;
    }

    const action = String(args[0] || 'show').toLowerCase();
    if (!['on', 'off', 'show'].includes(action)) {
      await socket.sendMessage(from, {
        text: redDragon('GROUP WELCOME', ['Usage: .welcome on', '.welcome off', '.welcome'], footer)
      }, { quoted: msg });
      return;
    }

    const current = { ...((await getUserConfig?.()) || {}) };
    if (action === 'show') {
      const state = isGroupWelcomeEnabled(current, from) ? 'ON' : 'OFF';
      await socket.sendMessage(from, {
        text: redDragon('GROUP WELCOME', [`Welcome messages are ${state} in this group.`, 'Use .welcome on or .welcome off to change it.'], footer)
      }, { quoted: msg });
      return;
    }

    if (typeof setUserConfig !== 'function') {
      await socket.sendMessage(from, {
        text: redDragon('GROUP WELCOME', ['Could not save the setting. Please try again later.'], footer)
      }, { quoted: msg });
      return;
    }
    const enabled = action === 'on';
    await setUserConfig(setGroupWelcomeEnabled(current, from, enabled));
    await socket.sendMessage(from, {
      text: redDragon('GROUP WELCOME', [
        `Welcome messages are now ${enabled ? 'ON' : 'OFF'} in this group.`,
        enabled ? 'New members will receive the themed REDDRAGON welcome.' : 'New members will no longer receive a welcome message.'
      ], footer)
    }, { quoted: msg });
  }
};
