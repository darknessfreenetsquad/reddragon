'use strict';

const { redDragon, cleanFileName } = require('../lib/response-style');
const { getDfsYouTubeVideo } = require('../lib/dfs-youtube');

function clean(value) {
  return String(value || 'Unknown').replace(/[\r\n]+/g, ' ').trim().slice(0, 180);
}

module.exports = {
  commands: ['ytv1', 'ytdl', 'ytvideo'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const url = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
    if (!/^https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\//i.test(url)) {
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE VIDEO', ['Usage: .ytv1 <YouTube URL>', 'Example: .ytv1 https://youtu.be/PtFMh6Tccag'], footer)
      }, { quoted: msg });
      return;
    }
    await socket.sendMessage(from, { react: { text: '📥', key: msg.key } });
    try {
      const result = await getDfsYouTubeVideo(url, '720');
      const caption = redDragon('YOUTUBE VIDEO', ['Title: ' + clean(result.title), 'Provider: ' + result.provider, 'Download complete.'], footer);
      try {
        await socket.sendMessage(from, { video: result.buffer, mimetype: 'video/mp4', caption }, { quoted: msg });
      } catch (sendError) {
        console.warn('[YTV1] Video message failed; sending as document:', sendError.message);
        await socket.sendMessage(from, {
          document: result.buffer, mimetype: 'video/mp4',
          fileName: cleanFileName(result.title + '.mp4', 'red-dragon-video.mp4'),
          caption
        }, { quoted: msg });
      }
    } catch (error) {
      console.error('[YTV1] Download failed:', error.message);
      await socket.sendMessage(from, { text: redDragon('YOUTUBE DOWNLOAD FAILED', [error.message], footer) }, { quoted: msg });
    }
  }
};
