'use strict';

const dfsApi = require('../lib/dfs-api');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['bible', 'verse', 'scripture', 'kjv'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const reference = args.join(' ').trim();
    if (!reference) {
      await socket.sendMessage(from, { text: redDragon('BIBLE VERSE', ['Usage: .bible John 3:16', 'Examples: .bible Psalm 23:1', '.bible Romans 8:28'], footer) }, { quoted: msg });
      return;
    }
    try {
      await socket.sendMessage(from, { react: { text: '📖', key: msg.key } });
      const { data } = await dfsApi.get('/api/v1/bot/bible', { reference });
      if (!Array.isArray(data.verses) || !data.verses.length) throw new Error('DFS API returned no verses for that reference.');
      const verseText = data.verses.map(verse => `[${verse.chapter}:${verse.verse}] ${String(verse.text || '').trim()}`).join('\n');
      await socket.sendMessage(from, { text: redDragon('BIBLE • KJV', [data.reference || reference, verseText, `Source: ${data.source || 'bible-api.com'} via DFS API`], footer) }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('BIBLE ERROR', [error.message || 'DFS Bible service is unavailable.', 'Try .bible John 3:16'], footer) }, { quoted: msg });
    }
  }
};
