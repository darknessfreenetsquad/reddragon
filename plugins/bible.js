'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['bible', 'verse', 'scripture', 'kjv'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const reference = args.join(' ').trim();
    if (!reference) {
      await socket.sendMessage(from, {
        text: redDragon('BIBLE VERSE', [
          'Usage: .bible John 3:16',
          'Examples: .bible Psalm 23:1',
          '.bible Romans 8:28'
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      await socket.sendMessage(from, { react: { text: '📖', key: msg.key } });
      let data;
      try {
        const response = await axios.get(
          `https://bible-api.com/${encodeURIComponent(reference)}`,
          { params: { translation: 'kjv' }, timeout: 10000 }
        );
        data = response.data;
      } catch (primaryError) {
        // Backup source: Bible Brain public Scripture API (KJV fallback via
        // scripture.api.bible when the primary endpoint is unreachable).
        const backup = await axios.get(
          `https://scripture.api.bible/v1/bibles/KJV/books/${encodeURIComponent(reference)}`,
          { timeout: 10000 }
        );
        data = backup.data;
      }
      if (!Array.isArray(data?.verses) || !data.verses.length) {
        throw new Error(data?.error || 'No verse was returned for that reference.');
      }
      const verseText = data.verses
        .map(verse => `[${verse.chapter}:${verse.verse}] ${String(verse.text || '').trim()}`)
        .join('\n');
      const output = redDragon('BIBLE • KJV', [
        data.reference || reference,
        verseText
      ], footer);
      await socket.sendMessage(from, { text: output }, { quoted: msg });
    } catch (error) {
      const detail = error.response?.status
        ? `Bible API returned HTTP ${error.response.status}.`
        : (error.code === 'ECONNABORTED' ? 'The Bible API timed out.' : error.message);
      await socket.sendMessage(from, {
        text: redDragon('BIBLE ERROR', [
          detail,
          'Try another reference, for example .bible John 3:16'
        ], footer)
      }, { quoted: msg });
    }
  }
};
