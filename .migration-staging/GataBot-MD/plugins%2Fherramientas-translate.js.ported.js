'use strict';

const { redDragon } = require('../lib/response-style');

const TRANSLATE_ENDPOINT = 'https://translate.googleapis.com/translate_a/single';
const LANGUAGE_GUIDE = 'https://cloud.google.com/translate/docs/languages';
const MAX_TEXT_LENGTH = 5000;
const LANGUAGE_CODE = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/i;

function getTextFromMessage(message) {
  if (!message || typeof message !== 'object') return '';
  if (typeof message.conversation === 'string') return message.conversation;

  for (const type of ['extendedTextMessage', 'imageMessage', 'videoMessage', 'documentMessage']) {
    const text = message[type]?.text || message[type]?.caption;
    if (typeof text === 'string' && text.trim()) return text.trim();
  }

  for (const wrapper of ['ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2', 'documentWithCaptionMessage']) {
    const nested = getTextFromMessage(message[wrapper]?.message);
    if (nested) return nested;
  }
  return '';
}

function getQuotedText(msg) {
  if (typeof msg?.quoted?.text === 'string' && msg.quoted.text.trim()) return msg.quoted.text.trim();

  const message = msg?.message || msg;
  const contextInfo = message?.extendedTextMessage?.contextInfo
    || message?.imageMessage?.contextInfo
    || message?.videoMessage?.contextInfo
    || message?.documentMessage?.contextInfo;
  return getTextFromMessage(contextInfo?.quotedMessage);
}

async function translateText(text, targetLanguage) {
  const params = new URLSearchParams({ client: 'gtx', sl: 'auto', tl: targetLanguage, dt: 't', q: text });
  const response = await fetch(`${TRANSLATE_ENDPOINT}?${params}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error(`Translation service returned HTTP ${response.status}`);

  const data = await response.json();
  const translated = Array.isArray(data?.[0])
    ? data[0].map(segment => Array.isArray(segment) ? segment[0] : '').join('')
    : '';
  if (!translated.trim()) throw new Error('Translation service returned no text');
  return translated.trim();
}

module.exports = {
  commands: ['translate', 'traducir', 'trad'],
  async run(ctx) {
    const { socket, from, msg, args = [], prefix = '.', footer } = ctx;
    const inputArgs = Array.isArray(args) ? args.map(String) : [];
    const firstArg = (inputArgs[0] || '').trim();
    const hasLanguage = LANGUAGE_CODE.test(firstArg);
    const targetLanguage = hasLanguage ? firstArg : 'es';
    const suppliedText = (hasLanguage ? inputArgs.slice(1) : inputArgs).join(' ').trim();
    const text = suppliedText || getQuotedText(msg);

    if (!text) {
      await socket.sendMessage(from, {
        text: redDragon('TRANSLATE', [
          `Usage: ${prefix}translate <language code> <text>`,
          `Example: ${prefix}translate en Hola, how are you?`,
          `You can also quote a message and use: ${prefix}translate en`,
          `Supported languages: ${LANGUAGE_GUIDE}`
        ], footer)
      }, { quoted: msg });
      return;
    }

    if (text.length > MAX_TEXT_LENGTH) {
      await socket.sendMessage(from, {
        text: redDragon('TRANSLATE', [`Please keep the text to ${MAX_TEXT_LENGTH} characters or fewer.`], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const translated = await translateText(text, targetLanguage);
      await socket.sendMessage(from, {
        text: redDragon('TRANSLATION', [`Target language: ${targetLanguage}`, translated], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[TRANSLATE] Translation request failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('TRANSLATION FAILED', [
          'The translation service could not process this text. Please try again later.',
          `Supported languages: ${LANGUAGE_GUIDE}`
        ], footer)
      }, { quoted: msg });
    }
  }
};
