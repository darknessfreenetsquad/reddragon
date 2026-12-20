'use strict';

const axios = require('axios');
const cheerio = require('cheerio');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['google', 'googlef'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const query = args.join(' ').trim();
    if (!query) {
      await socket.sendMessage(from, { text: redDragon('GOOGLE SEARCH', ['Enter something to search.', 'Example: .google latest Android news'], footer) }, { quoted: msg });
      return;
    }
    try {
      const response = await axios.get('https://html.duckduckgo.com/html/', {
        params: { q: query },
        timeout: 15000,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RED-XMD/1.0)' },
        maxContentLength: 2 * 1024 * 1024
      });
      const $ = cheerio.load(response.data);
      const results = [];
      $('.result').each((_, element) => {
        if (results.length >= 6) return;
        const title = $(element).find('.result__title').text().trim();
        const rawUrl = $(element).find('.result__a').attr('href');
        const description = $(element).find('.result__snippet').text().trim();
        if (!title || !rawUrl) return;
        let url = rawUrl;
        try {
          const parsed = new URL(rawUrl, 'https://duckduckgo.com');
          const redirect = parsed.searchParams.get('uddg');
          if (redirect) url = redirect;
        } catch (_) {}
        if (/^https?:\/\//i.test(url)) results.push({ title, url, description });
      });
      if (!results.length) throw new Error('No search results were returned. Try a different search phrase.');
      const lines = ['Query: ' + query, ...results.flatMap((item, index) => [
        '', (index + 1) + '. ' + item.title, item.url, item.description || 'No description available.'
      ])];
      await socket.sendMessage(from, { text: redDragon('WEB SEARCH RESULTS', lines, footer) }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('GOOGLE SEARCH', ['Search could not be completed.', error.message || 'Please try again later.'], footer)
      }, { quoted: msg });
    }
  }
};
