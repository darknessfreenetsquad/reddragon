'use strict';

const {
  listImageThemes,
  getActiveImageTheme,
  setActiveImageTheme
} = require('../lib/image-themes');
const { redDragon } = require('../lib/theme');

function textThemeList(active, prefix, footer, lead = '') {
  return redDragon('IMAGE THEMES', [
    lead,
    `Active: ${active.name}`,
    `Available: ${listImageThemes().join(', ')}`,
    `Usage: ${prefix}imagetheme <name>`
  ].filter(Boolean), footer);
}

module.exports = {
  commands: ['imagetheme', 'setimage', 'image-theme'],
  async run(ctx) {
    const { socket, msg, from, args = [], isOwner, footer, prefix = '.' } = ctx;
    if (!isOwner) {
      await socket.sendMessage(from, { text: redDragon('IMAGE THEME', ['Owner only.'], footer) }, { quoted: msg });
      return;
    }

    const firstArg = String(args[0] || '').trim();
    if (!firstArg || firstArg.toLowerCase() === 'page') {
      const active = getActiveImageTheme();
      await socket.sendMessage(from, { text: textThemeList(active, prefix, footer) }, { quoted: msg });
      return;
    }

    if (!setActiveImageTheme(firstArg)) {
      const active = getActiveImageTheme();
      await socket.sendMessage(from, { text: textThemeList(active, prefix, footer, `Unknown theme: ${firstArg}.`) }, { quoted: msg });
      return;
    }

    const active = getActiveImageTheme();
    await socket.sendMessage(from, {
      text: redDragon('IMAGE THEME UPDATED', [
        `Active: ${active.name}`,
        'This selection is global for RedDragon artwork sent in private chats, groups, and supported channel posts.',
        'It changes the bot images, not each participant’s personal WhatsApp wallpaper or chat appearance.'
      ], footer)
    }, { quoted: msg });
  }
};
