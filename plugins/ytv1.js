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
    const parts = Array.isArray(args) ? [...args] : String(args || '').trim().split(/\s+/);
    const requestedQuality = /^\d{3,4}$/.test(String(parts[parts.length - 1] || '')) ? String(parts.pop()) : 'best';
    const url = parts.join(' ').trim();
    if (!/^https:\/\/(?:(?:www\.|m\.|music\.)?youtube\.com|youtu\.be|(?:www\.)?youtube-nocookie\.com)\//i.test(url)) {
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE VIDEO', ['Usage: .ytvideo <YouTube URL> [quality]', 'Example: .ytvideo https://youtu.be/VIDEO_ID 720', 'Omit quality to use the best available.'], footer)
      }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, { react: { text: '📥', key: msg.key } }).catch(() => {});
    try {
      const info = await dfsApi.get('/api/v1/youtube', { url, action: 'info' });
      const video = info.video || {};
      const quality = requestedQuality === 'best' ? (video.default?.quality || 'best') : requestedQuality;
      if (quality !== 'best' && !video.availableQualities?.some(height => Number(height) <= Number(quality))) {
        throw new Error('That quality is not available for this video. Available: ' + (video.availableQualities || []).join(', '));
      }
      const media = await dfsApi.getBinary('/api/v1/youtube', {
        url, action: 'download', type: 'video', quality, delivery: 'file'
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
