'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

const PROVIDERS = [
  'https://translate.terraprint.co/translate',
  'https://libretranslate.de/translate'
];

module.exports = {
  commands: ['translate', 'translat'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const input = args.join(' ').trim();
    const match = input.match(/^([a-z]{2,3})\s+(.+)$/i);
    if (!match) {
      await socket.sendMessage(from, { text: redDragon('TRANSLATOR', [
        'Usage: .translate <language-code> <text>',
        'Example: .translate zu Hello, how are you?',
        'Example: .translat fr Good morning',
        'Aliases: .translate and .translat'
      ], footer) }, { quoted: msg });
      return;
    }
    const target = match[1].toLowerCase();
    const textToTranslate = match[2].trim();
    if (textToTranslate.length > 1500) {
      await socket.sendMessage(from, { text: redDragon('TRANSLATOR', ['Text is too long. Keep it under 1500 characters.'], footer) }, { quoted: msg });
      return;
    }
    let lastError;
    for (const url of PROVIDERS) {
      try {
        const { data } = await axios.post(url, {
          q: textToTranslate, source: 'auto', target, format: 'text'
        }, { timeout: 15000, headers: { 'Content-Type': 'application/json' } });
        if (!data?.translatedText) throw new Error('Translation provider returned no result.');
        await socket.sendMessage(from, { text: redDragon('TRANSLATION', [
          'Target language: ' + target,
          '',
          data.translatedText,
          '',
          'Source language: auto-detected'
        ], footer) }, { quoted: msg });
        return;
      } catch (error) {
        lastError = error;
      }
    }
    await socket.sendMessage(from, { text: redDragon('TRANSLATOR ERROR', [
      'Translation service is unavailable or does not support that language code.',
      lastError?.message || 'Try again later.'
    ], footer) }, { quoted: msg });
  }
};