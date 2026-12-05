'use strict';

const { searchYouTube } = require('../lib/youtube-search');
const { redDragon } = require('../lib/response-style');

function clean(value, max = 140) {
  return String(value || 'Unknown').replace(/[\\r\\n]+/g, ' ').trim().slice(0, max);
}

module.exports = {
  commands: ['ytsearch'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const query = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
    if (!query) {
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE SEARCH', ['Usage: .ytsearch <search words>', 'Example: .ytsearch amapiano 2026'], footer)
      }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, { react: { text: '🔎', key: msg.key } });
    try {
      const result = await searchYouTube(query);
      const video = result.videos?.[0];
      if (!video) throw new Error('No YouTube results found. Try different search words.');

      const lines = [
        'Title: ' + clean(video.title, 180),
        'Channel: ' + clean(video.author?.name),
        'Duration: ' + clean(video.timestamp || 'Unknown'),
        'Link: ' + video.url
      ];
      const caption = redDragon('YOUTUBE SEARCH RESULT', lines, footer);

      if (video.thumbnail) {
        await socket.sendMessage(from, { image: { url: video.thumbnail }, caption }, { quoted: msg });
      } else {
        await socket.sendMessage(from, { text: caption }, { quoted: msg });
      }
    } catch (error) {
      console.error('[YTSEARCH] Search failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE SEARCH FAILED', [error.message], footer)
      }, { quoted: msg });
    }
  }
};
