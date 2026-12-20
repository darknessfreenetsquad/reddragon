'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['tiktoksearch', 'ttsearch'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const query = args.join(' ').trim();
    if (!query) {
      await socket.sendMessage(from, { text: redDragon('TIKTOK SEARCH', ['Usage: .tiktoksearch <keywords>'], footer) }, { quoted: msg });
      return;
    }
    try {
      const { data } = await axios.get('https://www.tikwm.com/api/feed/search', {
        params: { keywords: query, count: 8, cursor: 0, web: 1 },
        timeout: 25000,
        headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' }
      });
      const videos = data?.data?.videos || data?.data?.aweme_list || [];
      const results = videos.slice(0, 6).map((item, index) => {
        const title = String(item.title || item.desc || 'TikTok video').replace(/[\r\n]+/g, ' ').slice(0, 150);
        const author = item.author?.unique_id || item.author?.nickname || 'Unknown creator';
        const url = item.share_url || (item.id ? 'https://www.tiktok.com/@' + encodeURIComponent(author) + '/video/' + item.id : '');
        return (index + 1) + '. ' + title + '\nCreator: ' + author + (url ? '\nLink: ' + url : '');
      });
      if (!results.length) throw new Error('No videos were returned for that search.');
      await socket.sendMessage(from, { text: redDragon('TIKTOK SEARCH RESULTS', results, footer) }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('TIKTOK SEARCH FAILED', [error.message], footer) }, { quoted: msg });
    }
  }
};
