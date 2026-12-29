'use strict';

const { redDragon } = require('../lib/response-style');

const LANGUAGES = {
  es: 'Spanish',
  en: 'English',
  id: 'Indonesian',
  ar: 'Arabic',
  pt: 'Portuguese'
};

module.exports = {
  commands: ['idioma', 'languaje', 'idiomas', 'languajes', 'languages', 'language'],

  async run(ctx) {
    const {
      socket,
      from,
      msg,
      args = [],
      prefix = '.',
      footer,
      isOwner,
      getUserConfig,
      setUserConfig
    } = ctx;

    if (!isOwner) {
      await socket.sendMessage(from, {
        text: redDragon('LANGUAGE PREFERENCE', ['Only the owner can change this setting.'], footer)
      }, { quoted: msg });
      return;
    }

    const requested = String(args[0] || '').trim().toLowerCase();
    if (!requested) {
      const saved = await getUserConfig() || {};
      const currentCode = String(saved.LANGUAGE || '').toLowerCase();
      const current = LANGUAGES[currentCode] || 'Not set';
      const choices = Object.entries(LANGUAGES).map(([code, name]) => `${name}: ${prefix}language ${code}`);

      await socket.sendMessage(from, {
        text: redDragon('LANGUAGE PREFERENCE', [
          `Saved preference: ${current}${currentCode && LANGUAGES[currentCode] ? ` (${currentCode})` : ''}`,
          'Choose a preference using one of these codes:',
          ...choices,
          'Note: this build has no localization dictionaries, so current bot responses remain in English.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    if (!Object.prototype.hasOwnProperty.call(LANGUAGES, requested)) {
      await socket.sendMessage(from, {
        text: redDragon('LANGUAGE PREFERENCE', [
          `Unsupported language code: ${requested}`,
          `Available codes: ${Object.keys(LANGUAGES).join(', ')}`,
          `Usage: ${prefix}language <code>`
        ], footer)
      }, { quoted: msg });
      return;
    }

    const saved = await getUserConfig() || {};
    saved.LANGUAGE = requested;
    await setUserConfig(saved);

    await socket.sendMessage(from, {
      text: redDragon('LANGUAGE PREFERENCE SAVED', [
        `Preference: ${LANGUAGES[requested]} (${requested})`,
        'This build has no localization dictionaries, so existing bot responses remain in English.'
      ], footer)
    }, { quoted: msg });
  }
};
