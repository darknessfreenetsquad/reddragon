'use strict';

const axios = require('axios');
const { redDragon, cleanFileName } = require('../lib/response-style');

const API_BASE = 'https://api-abztech.apps.mistral.run/tools/textpro';
const VALID_STYLES = [
  'neon', 'glitter', 'fire', 'shadow', 'gradient', 'dropwater',
  'cloud', 'pixel', 'underwater', 'summer', 'thunder', 'pencil', 'leaves'
];

module.exports = {
  commands: ['textpro', 'txtpro', 'texteffect', 'te'],
  async run(ctx) {
    const { socket, from, msg, args = [], footer } = ctx;
    try {
      let style = 'neon';
      let text = args.join(' ').trim();

      if (text.includes('|')) {
        const parts = text.split('|');
        style = parts[0].trim().toLowerCase();
        text = parts.slice(1).join('|').trim();
      }

      const firstWord = String(args[0] || '').toLowerCase();
      if (VALID_STYLES.includes(firstWord) && args.length > 1) {
        style = firstWord;
        text = args.slice(1).join(' ').trim();
      }

      if (!text) {
        await socket.sendMessage(from, {
          text: redDragon('TEXT PRO EFFECTS', [
            'Available styles:',
            ...VALID_STYLES.map(name => '✦ ' + name),
            '',
            'Usage:',
            '.textpro MOVIEX',
            '.textpro neon | ABZTECH',
            '.textpro cloud HELLO WORLD',
            '.textpro pixel | GAMER'
          ], footer)
        }, { quoted: msg });
        return;
      }

      if (!VALID_STYLES.includes(style)) {
        await socket.sendMessage(from, {
          text: redDragon('TEXT PRO', ['Unknown style: ' + style, 'Choose: ' + VALID_STYLES.join(', ')], footer)
        }, { quoted: msg });
        return;
      }
      if (text.length > 160) {
        await socket.sendMessage(from, {
          text: redDragon('TEXT PRO', ['Text is too long. Keep it under 160 characters.'], footer)
        }, { quoted: msg });
        return;
      }

      await socket.sendMessage(from, {
        text: redDragon('TEXT PRO', ['Generating ' + style + ' effect…'], footer)
      }, { quoted: msg });

      const response = await axios.get(API_BASE, {
        params: { text, style },
        responseType: 'arraybuffer',
        timeout: 45000,
        maxContentLength: 15 * 1024 * 1024,
        maxBodyLength: 15 * 1024 * 1024
      });
      const imageBuffer = Buffer.from(response.data);
      const contentType = String(response.headers?.['content-type'] || '').toLowerCase();
      if (!imageBuffer.length || (contentType && !contentType.includes('image/'))) {
        throw new Error('Text effect service did not return an image.');
      }

      const caption = redDragon('TEXT EFFECT', [
        'Text: ' + text,
        'Style: ' + style.toUpperCase(),
        'Powered by XliconV2'
      ], footer);

      await socket.sendMessage(from, {
        image: imageBuffer,
        mimetype: contentType.startsWith('image/png') ? 'image/png' : 'image/jpeg',
        fileName: cleanFileName('textpro-' + style + '-' + text) + '.jpg',
        caption,
        contextInfo: {
          forwardingScore: 999,
          isForwarded: true,
          forwardedNewsletterMessageInfo: {
            newsletterJid: '120363230794474148@newsletter',
            newsletterName: 'RedDragon Text Effects',
            serverMessageId: 1
          }
        }
      }, { quoted: msg });
    } catch (error) {
      console.error('[TEXTPRO] Error:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('TEXT PRO', ['Failed to generate image. Try again later.', error.message || 'Provider error'], footer)
      }, { quoted: msg }).catch(() => {});
    }
  }
};
