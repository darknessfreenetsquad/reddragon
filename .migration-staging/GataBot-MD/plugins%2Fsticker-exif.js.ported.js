'use strict';

const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['exif'],
  async run(ctx) {
    const {
      socket,
      from,
      msg,
      args = [],
      prefix = '.',
      footer = '',
      getUserConfig,
      setUserConfig
    } = ctx;

    const reply = (title, lines) => socket.sendMessage(from, {
      text: redDragon(title, lines, footer)
    }, { quoted: msg });

    const input = args.join(' ').trim();
    if (!input) {
      await reply('STICKER EXIF SETTINGS', [
        `Usage: ${prefix}exif <pack name> | <author>`,
        `Example: ${prefix}exif Red Dragon | Red Dragon Team`,
        'The author is optional.'
      ]);
      return;
    }

    const [rawPackName = '', ...authorParts] = input.split('|');
    const packName = rawPackName.trim();
    const author = authorParts.join('|').trim();

    if (!packName) {
      await reply('STICKER EXIF SETTINGS', ['Enter a sticker pack name before the | separator.']);
      return;
    }
    if (packName.length > 100 || author.length > 100) {
      await reply('STICKER EXIF SETTINGS', ['Pack name and author must each be 100 characters or fewer.']);
      return;
    }
    if (typeof getUserConfig !== 'function' || typeof setUserConfig !== 'function') {
      await reply('STICKER EXIF SETTINGS', ['Per-user settings are unavailable, so these preferences could not be saved.']);
      return;
    }

    try {
      const saved = { ...((await getUserConfig()) || {}) };
      saved.STICKER_PACKNAME = packName;
      saved.STICKER_AUTHOR = author;
      await setUserConfig(saved);

      await reply('STICKER EXIF UPDATED', [
        'Your sticker metadata preferences have been saved.',
        `Pack name: ${packName}`,
        `Author: ${author || '(empty)'}`
      ]);
    } catch (error) {
      console.error('Failed to save sticker EXIF preferences:', error);
      await reply('STICKER EXIF SETTINGS', ['Could not save your preferences. Please try again later.']);
    }
  }
};
