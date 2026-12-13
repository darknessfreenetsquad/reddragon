'use strict';

const dfsApi = require('../lib/dfs-api');
const { redDragon } = require('../lib/response-style');

function clean(value, max = 140) { return String(value || 'Unknown').replace(/[\r\n]+/g, ' ').trim().slice(0, max); }

module.exports = {
  commands: ['ytsearch'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const query = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
    if (!query) {
      await socket.sendMessage(from, { text: redDragon('YOUTUBE SEARCH', ['Usage: .ytsearch <search words>', 'Example: .ytsearch amapiano 2026'], footer) }, { quoted: msg });
      return;
    }
    await socket.sendMessage(from, { react: { text: '🔎', key: msg.key } });
    try {
      const { data } = await dfsApi.get('/api/v1/bot/youtube/search', { q: query });
      const video = data.results?.[0];
      if (!video) throw new Error('No YouTube results found. Try different search words.');
      const lines = ['Title: ' + clean(video.title, 180), 'Channel: ' + clean(video.author?.name), 'Link: ' + video.url, 'Metadata via YouTube Data API; media downloads are unavailable.'];
      const caption = redDragon('YOUTUBE SEARCH RESULT', lines, footer);
      if (video.thumbnail) await socket.sendMessage(from, { image: { url: video.thumbnail }, caption }, { quoted: msg });
      else await socket.sendMessage(from, { text: caption }, { quoted: msg });
    } catch (error) {
      console.error('[YTSEARCH] DFS search failed:', error.message);
      await socket.sendMessage(from, { text: redDragon('YOUTUBE SEARCH FAILED', [error.message], footer) }, { quoted: msg });
    }
  }
};
