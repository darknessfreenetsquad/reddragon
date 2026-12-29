'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

const WIKIPEDIA_API = 'https://es.wikipedia.org/w/api.php';
const MAX_EXTRACT_LENGTH = 2800;

function formatExtract(value) {
  const text = String(value || '').replace(/\r/g, '').replace(/[\t ]+\n/g, '\n').trim();
  if (text.length <= MAX_EXTRACT_LENGTH) return text;
  return `${text.slice(0, MAX_EXTRACT_LENGTH - 1).trimEnd()}…`;
}

module.exports = {
  commands: ['wiki', 'wikipedia'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const query = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();

    if (!query) {
      await socket.sendMessage(from, {
        text: redDragon('WIKIPEDIA', ['Usage: .wiki <topic>', 'Example: .wiki Universe'], footer)
      }, { quoted: msg });
      return;
    }

    if (query.length > 200) {
      await socket.sendMessage(from, {
        text: redDragon('WIKIPEDIA', ['Topics must be 200 characters or fewer.'], footer)
      }, { quoted: msg });
      return;
    }

    try {
      await socket.sendMessage(from, { react: { text: '🔎', key: msg.key } });
      const response = await axios.get(WIKIPEDIA_API, {
        params: {
          action: 'query',
          format: 'json',
          formatversion: 2,
          redirects: 1,
          prop: 'extracts|info',
          inprop: 'url',
          exintro: 1,
          explaintext: 1,
          exchars: MAX_EXTRACT_LENGTH,
          titles: query
        },
        timeout: 12000
      });

      const page = response.data?.query?.pages?.[0];
      if (!page || page.missing || !page.extract?.trim()) {
        await socket.sendMessage(from, {
          text: redDragon('WIKIPEDIA', [`No article summary was found for “${query}”. Try another topic.`], footer)
        }, { quoted: msg });
        return;
      }

      const lines = [
        `Article: ${page.title || query}`,
        '',
        formatExtract(page.extract),
        page.fullurl ? `Source: ${page.fullurl}` : 'Source: Spanish Wikipedia'
      ];
      await socket.sendMessage(from, {
        text: redDragon('WIKIPEDIA SEARCH RESULT', lines, footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[WIKIPEDIA] Lookup failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('WIKIPEDIA LOOKUP FAILED', ['The article could not be retrieved. Try again shortly or use a different topic.'], footer)
      }, { quoted: msg });
    }
  }
};
