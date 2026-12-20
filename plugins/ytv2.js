'use strict';

const dfsApi = require('../lib/dfs-api');
const { redDragon, cleanFileName } = require('../lib/response-style');

function clean(value) {
  return String(value || 'Unknown').replace(/[\r\n]+/g, ' ').trim().slice(0, 180);
}

module.exports = {
  commands: ['ytv2', 'ytaudio'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const url = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
    let parsedUrl;
    try { parsedUrl = new URL(url); } catch (_) { parsedUrl = null; }
    const allowedHosts = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com'];
    if (!parsedUrl || parsedUrl.protocol !== 'https:' || !allowedHosts.includes(parsedUrl.hostname.toLowerCase())) {
      await socket.sendMessage(from, { text: redDragon('YOUTUBE AUDIO', ['Usage: .ytaudio <YouTube URL>', 'Example: .ytaudio https://youtu.be/VIDEO_ID'], footer) }, { quoted: msg });
      return;
    }
    await socket.sendMessage(from, { text: redDragon('YOUTUBE AUDIO', ['Usage: .ytaudio <YouTube URL>', 'Example: .ytaudio https://youtu.be/VIDEO_ID'], footer) }, { quoted: msg });
      return;
    }
    await socket.sendMessage(from, { react: { text: '🎵', key: msg.key } }).catch(() => {});
    try {
      const info = await dfsApi.get('/api/v1/youtube', { url, action: 'info' });
      const video = info.video || {};
      const media = await dfsApi.getBinary('/api/v1/youtube', { url, action: 'download', type: 'audio', delivery: 'file' }, { timeout: 15 * 60 * 1000, maxBytes: 100 * 1024 * 1024 });
      const title = clean(video.title);
      await socket.sendMessage(from, {
        document: media.buffer, mimetype: 'audio/mpeg',
        fileName: cleanFileName(title + '.mp3', 'red-dragon-audio.mp3'),
        caption: redDragon('DFS YOUTUBE MP3', ['Title: ' + title, 'Provider: DFS SourceAPI (yt-dlp)', 'MP3 download complete.'], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[YTV2] Audio download failed:', error.message);
      await socket.sendMessage(from, { text: redDragon('YOUTUBE AUDIO FAILED', [clean(error.message), 'Check DFS backend yt-dlp and FFmpeg availability.'], footer) }, { quoted: msg });
    }
  }
};
