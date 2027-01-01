'use strict';

const { redDragon } = require('../lib/response-style');
const localStore = require('../local-store');

module.exports = {
  commands: ['aisafety'],
  async run(ctx) {
    const { socket, from, msg, args = [], footer } = ctx;
    if (!ctx.isOwner) {
      await socket.sendMessage(from, {
        text: redDragon('AI SAFETY', ['Only the bot owner can change or inspect this setting.'], footer)
      }, { quoted: msg });
      return;
    }

    const action = String(args[0] || 'status').toLowerCase();
    if (action === 'status') {
      const enabled = await localStore.getSetting('aiSafetyEnabled', true);
      await socket.sendMessage(from, {
        text: redDragon('AI SAFETY', [
          `Response filter: ${enabled ? 'ON 🛡️' : 'OFF ⚠️'}`,
          'Default: ON',
          'Commands: .aisafety on | .aisafety off | .aisafety status'
        ], footer)
      }, { quoted: msg });
      return;
    }

    if (action !== 'on' && action !== 'off') {
      await socket.sendMessage(from, {
        text: redDragon('AI SAFETY', ['Usage: .aisafety on/off/status'], footer)
      }, { quoted: msg });
      return;
    }

    const enabled = action === 'on';
    await localStore.setSetting('aiSafetyEnabled', enabled);
    await socket.sendMessage(from, {
      text: redDragon('AI SAFETY', [
        `Response filter: ${enabled ? 'ON 🛡️' : 'OFF ⚠️'}`,
        enabled
          ? 'Unsafe AI replies will be blocked before they reach WhatsApp.'
          : 'Warning: provider replies will no longer receive this extra output filter.'
      ], footer)
    }, { quoted: msg });
  }
};
