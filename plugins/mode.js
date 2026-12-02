'use strict';

const { redDragon } = require('../lib/response-style');

const MODES = new Set(['public', 'group', 'private']);

module.exports = {
  commands: ['mode'],
  async run(ctx) {
    const { socket, from, msg, args, footer, isOwner, getUserConfig, setUserConfig } = ctx;
    if (!isOwner) {
      await socket.sendMessage(from, { text: redDragon('BOT MODE', ['Only the owner can change the bot mode.'], footer) }, { quoted: msg });
      return;
    }

    const requested = String(args[0] || '').toLowerCase();
    if (!requested) {
      const saved = await getUserConfig() || {};
      const current = String(saved.WORK_TYPE || 'public').toLowerCase();
      await socket.sendMessage(from, {
        text: redDragon('BOT MODE', [
          `Current mode: ${current}`,
          'Available: public, group, private',
          'Usage: .mode public | .mode group | .mode private'
        ], footer)
      }, { quoted: msg });
      return;
    }

    const mode = requested === 'groups' ? 'group' : requested;
    if (!MODES.has(mode)) {
      await socket.sendMessage(from, { text: redDragon('BOT MODE', ['Choose public, group, or private.', 'Usage: .mode public | .mode group | .mode private'], footer) }, { quoted: msg });
      return;
    }

    const saved = await getUserConfig() || {};
    saved.WORK_TYPE = mode;
    await setUserConfig(saved);
    await socket.sendMessage(from, {
      text: redDragon('BOT MODE UPDATED', [
        `Mode: ${mode}`,
        mode === 'public' ? 'Everyone can use commands in chats.' :
          mode === 'group' ? 'Commands are enabled in groups only.' :
            'Only the owner can use commands.'
      ], footer)
    }, { quoted: msg });
  }
};
