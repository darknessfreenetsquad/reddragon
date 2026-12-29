'use strict';

const { searchYouTube } = require('../lib/youtube-search');
const { redDragon } = require('../lib/response-style');

const MAX_RESULTS = 10;

function clean(value, maxLength = 180) {
  return String(value || 'Unknown')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, maxLength);
}

module.exports = {
  // ytsearch is already registered by the target's ytsearch plugin.
  commands: ['playlist', 'ytbuscar', 'yts', 'ytsearch2'],

  async run(ctx) {
    const { socket, from, msg, args, prefix, footer } = ctx;
    const commandPrefix = prefix || '.';
    const query = (Array.isArray(args) ? args.join(' ') : String(args || ''))
      .trim()
      .slice(0, 200);

    if (!query) {
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE SEARCH', [
          `Usage: ${commandPrefix}yts <video or channel name>`,
          `Example: ${commandPrefix}yts amapiano mix`
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      if (msg?.key) {
        await socket.sendMessage(from, { react: { text: '🔎', key: msg.key } });
      }

      const result = await searchYouTube(query);
      const allVideos = Array.isArray(result?.videos) ? result.videos : [];
      const videos = allVideos.slice(0, MAX_RESULTS);
      if (!videos.length) {
        await socket.sendMessage(from, {
          text: redDragon('YOUTUBE SEARCH', ['No results were found. Try another search.'], footer)
        }, { quoted: msg });
        return;
      }

      const lines = [`Query: ${clean(query, 200)}`, ''];
      videos.forEach((video, index) => {
        const url = /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]+/.test(String(video.url || ''))
          ? video.url
          : '';
        if (!url) return;

        lines.push(
          `${index + 1}. ${clean(video.title)}`,
          `Duration: ${clean(video.timestamp || 'Unknown', 40)}`,
          `Link: ${url}`,
          `Audio: ${commandPrefix}ytmp3 ${url} | Video: ${commandPrefix}ytmp4 ${url}`,
          `Audio document: ${commandPrefix}play3 ${url} | Video document: ${commandPrefix}play4 ${url}`,
          ''
        );
      });

      if (lines.length === 2) {
        await socket.sendMessage(from, {
          text: redDragon('YOUTUBE SEARCH', ['No usable video results were found. Try another search.'], footer)
        }, { quoted: msg });
        return;
      }
      if (allVideos.length > MAX_RESULTS) lines.push(`Showing the first ${MAX_RESULTS} results.`);

      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE SEARCH RESULTS', lines, footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[YOUTUBE SEARCH] Search failed:', error?.message || error);
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE SEARCH FAILED', ['The search could not be completed. Please try again later.'], footer)
      }, { quoted: msg });
    }
  }
};
