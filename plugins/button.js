'use strict';

const { redDragon } = require('../lib/response-style');
const { sendQuickReplyButtons } = require('../lib/interactive-buttons');
const {
  BUTTONS_ENABLED_KEY,
  LEGACY_BUTTONS_ENABLED_KEY,
  isInteractiveButtonsEnabled
} = require('../lib/button-config');

module.exports = {
  commands: ['button'],
  async run(ctx) {
    const { socket, from, msg, args, footer, prefix = '.', isOwner, getUserConfig, setUserConfig } = ctx;
    if (!isOwner) {
      await socket.sendMessage(from, { text: redDragon('BUTTONS', ['Owner only.'], footer) }, { quoted: msg });
      return;
    }

    const action = String(args?.[0] || '').toLowerCase();
    const current = await getUserConfig?.() || {};
    if (!['on', 'off'].includes(action)) {
      const enabled = isInteractiveButtonsEnabled(current);
      const statusText = redDragon('INTERACTIVE BUTTONS', [
        `Status: ${enabled ? 'ON' : 'OFF'}`,
        enabled
          ? 'Button choices are enabled for command menus, theme selection, and music actions.'
          : 'Button choices are disabled; text and direct command use still work.',
        'Usage: .button on or .button off'
      ], footer);
      if (enabled) {
        await sendQuickReplyButtons(socket, from, {
          text: statusText,
          title: 'RED XMD BUTTONS',
          footer,
          buttons: [
            { label: 'COMMANDS', id: `${prefix}menu` },
            { label: 'TURN BUTTONS OFF', id: `${prefix}button off` }
          ],
          quoted: msg
        });
      } else {
        await socket.sendMessage(from, { text: statusText }, { quoted: msg });
      }
      return;
    }

    const enabled = action === 'on';
    await setUserConfig?.({
      ...current,
      [BUTTONS_ENABLED_KEY]: enabled,
      [LEGACY_BUTTONS_ENABLED_KEY]: enabled
    });
    const statusText = redDragon('INTERACTIVE BUTTONS', [
      `Status: ${enabled ? 'ON ✅' : 'OFF ❌'}`,
      enabled
        ? 'Command catalog, theme choices, and music actions will use interactive buttons.'
        : 'Interactive choices are off. Use command text; .button on turns buttons back on.'
    ], footer);

    if (enabled) {
      await sendQuickReplyButtons(socket, from, {
        text: statusText,
        title: 'RED XMD BUTTONS',
        footer,
        buttons: [
          { label: 'COMMANDS', id: `${prefix}menu` },
          { label: 'THEMES', id: `${prefix}imagetheme` },
          { label: 'TURN OFF', id: `${prefix}button off` }
        ],
        quoted: msg
      });
    } else {
      await socket.sendMessage(from, { text: statusText }, { quoted: msg });
    }
  }
};

module.exports.CONFIG_KEY = BUTTONS_ENABLED_KEY;
