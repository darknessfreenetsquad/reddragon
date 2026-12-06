'use strict';

const { redDragon } = require('../lib/response-style');

const CONFIG_KEY = 'MENU_BUTTONS_ENABLED';

module.exports = {
  commands: ['button'],
  async run(ctx) {
    const { socket, from, msg, args, footer, isOwner, getUserConfig, setUserConfig } = ctx;
    if (!isOwner) {
      await socket.sendMessage(from, { text: redDragon('MENU BUTTONS', ['Owner only.'], footer) }, { quoted: msg });
      return;
    }

    const action = String(args?.[0] || '').toLowerCase();
    const current = await getUserConfig() || {};
    if (!['on', 'off'].includes(action)) {
      const enabled = current[CONFIG_KEY] !== false;
      await socket.sendMessage(from, {
        text: redDragon('MENU BUTTONS', [
          `Status: ${enabled ? 'ON' : 'OFF'}`,
          'Usage: .button on or .button off'
        ], footer)
      }, { quoted: msg });
      return;
    }

    const enabled = action === 'on';
    await setUserConfig({ ...current, [CONFIG_KEY]: enabled });
    await socket.sendMessage(from, {
      text: redDragon('MENU BUTTONS', [
        `Status: ${enabled ? 'ON ✅' : 'OFF ❌'}`,
        enabled ? 'The next .menu will include clickable buttons.' : 'The next .menu will use text only.'
      ], footer)
    }, { quoted: msg });
  }
};

module.exports.CONFIG_KEY = CONFIG_KEY;
