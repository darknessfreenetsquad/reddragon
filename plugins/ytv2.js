'use strict';

const dfsApi = require('../lib/dfs-api');
const { redDragon, cleanFileName } = require('../lib/response-style');

function clean(value) {
  return String(value || 'Unknown').replace(/[\r\n]+/g, ' ').trim().slice(0, 180);
}

module.exports = {
  commands: ['ytv2', 'ytaudio'],
  async run(ctx) {
    const { socket, from, msg, args, command, footer } = ctx;
    const url = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
    if (!/^https:\/\/(?:(?:www\.|m\.|music\.)?youtube\.com|youtu\.be|(?:www\.)?youtube-nocookie\.com)\//i.test(url)) {
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE AUDIO', ['Usage: .ytaudio <YouTube URL>', 'Example: .ytaudio https://youtu.be/VIDEO_ID'], footer)
      }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, { react: { text: '🎵', key: msg.key } }).catch(() => {});
    try {
      const info = await dfsApi.get('/api/v1/youtube', { url, action: 'info' });
      const video = info.video || {};
      const delivery = 'document';
      const media = await dfsApi.getBinary('/api/v1/youtube', {
        url, action: 'download', type: 'audio', delivery
      }, { timeout: 15 * 60 * 1000, maxBytes: 100 * 1024 * 1024 });

      const title = clean(video.title);
      await socket.sendMessage(from, {
        document: media.buffer,
        mimetype: 'audio/mpeg',
        fileName: cleanFileName(title + '.mp3', 'red-dragon-audio.mp3'),
        caption: redDragon('DFS YOUTUBE MP3', ['Title: ' + title, 'MP3 download complete.'], footer)
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('DFS YOUTUBE AUDIO FAILED', [error.message], footer) }, { quoted: msg });
    }
  }
};
