'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['bible', 'verse', 'scripture', 'kjv'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const reference = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();

    if (!reference) {
      return socket.sendMessage(from, {
        text: redDragon('BIBLE VERSE • KJV', [
          'Usage: .bible <Book> <Chapter>:<Verse>',
          '',
          'Examples:',
          '.bible John 3:16',
          '.bible Psalm 23:1',
          '.bible Romans 8:28',
          '.bible Genesis 1:1',
          '.bible Proverbs 3:5-6'
        ], footer)
      }, { quoted: msg });
    }

    try {
      await socket.sendMessage(from, { react: { text: '⏳', key: msg.key } });

      const url = 'https://bible-api.com/' + encodeURIComponent(reference) + '?translation=kjv';
      const response = await axios.get(url, { timeout: 15000 });
      const data = response.data;

      if (data?.error || !Array.isArray(data?.verses) || !data.verses.length) {
        await socket.sendMessage(from, {
          text: redDragon('VERSE NOT FOUND', [
            'Verse not found: ' + reference,
            'Check the book name and reference format.'
          ], footer)
        }, { quoted: msg });
        await socket.sendMessage(from, { react: { text: '❌', key: msg.key } });
        return;
      }

      const verses = data.verses
        .map(v => '[' + v.chapter + ':' + v.verse + '] ' + String(v.text || '').trim())
        .join('\n');

      await socket.sendMessage(from, {
        text: redDragon('BIBLE • KJV', [
          '📖 ' + (data.reference || reference),
          '',
          verses,
          '',
          'KJV Bible'
        ], footer)
      }, { quoted: msg });

      await socket.sendMessage(from, { react: { text: '✅', key: msg.key } });
    } catch (error) {
      console.error('BIBLE plugin error:', error);
      await socket.sendMessage(from, {
        text: redDragon('BIBLE ERROR', [
          'Could not fetch verse. Check the reference and try again.',
          error.code === 'ECONNABORTED' ? 'Bible API timed out.' : ''
        ].filter(Boolean), footer)
      }, { quoted: msg });
      await socket.sendMessage(from, { react: { text: '❌', key: msg.key } });
    }
  }
};
