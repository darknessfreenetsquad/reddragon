'use strict';

const dfsApi = require('../lib/dfs-api');
const { redDragon, cleanFileName } = require('../lib/response-style');

function clean(value) {
  return String(value || 'Unknown').replace(/[\r\n]+/g, ' ').trim().slice(0, 180);
}

module.exports = {
  commands: ['ytv1', 'ytdl', 'ytvideo'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const url = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
    if (!/^https:\/\/(?:www\.|m\.)?(?:youtube\.com|youtu\.be)\//i.test(url)) {
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE VIDEO', ['Usage: .ytvideo <YouTube URL>', 'Example: .ytvideo https://youtu.be/VIDEO_ID'], footer)
      }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, { react: { text: '📥', key: msg.key } }).catch(() => {});
    try {
      const info = await dfsApi.get('/api/v1/youtube', { url, action: 'info' });
      const video = info.video || {};
      const quality = video.default?.quality || 'best';
      const media = await dfsApi.getBinary('/api/v1/youtube', {
        url, action: 'download', type: 'video', quality
      }, { timeout: 15 * 60 * 1000, maxBytes: 100 * 1024 * 1024 });

      const title = clean(video.title);
      const caption = redDragon('DFS YOUTUBE DOWNLOAD', [
        'Title: ' + title,
        'Quality: ' + (quality === 'best' ? 'Best available' : quality + 'p'),
        'Download complete.'
      ], footer);
      try {
        await socket.sendMessage(from, { video: media.buffer, mimetype: media.mime.startsWith('video/') ? media.mime : 'video/mp4', caption }, { quoted: msg });
      } catch (sendError) {
        await socket.sendMessage(from, {
          document: media.buffer,
          mimetype: media.mime || 'video/mp4',
          fileName: cleanFileName(title + '.mp4', 'red-dragon-video.mp4'),
          caption
        }, { quoted: msg });
      }
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('DFS YOUTUBE FAILED', [error.message], footer) }, { quoted: msg });
    }
  }
};
