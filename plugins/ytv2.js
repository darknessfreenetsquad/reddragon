'use strict';

const axios = require('axios');
const { redDragon, cleanFileName } = require('../lib/response-style');
const { getYouTubeVideo } = require('../lib/youtube-downloader');

const MEDIA_TIMEOUT = 60000;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

async function downloadVideo(url) {
  const response = await axios.get(url, {
    responseType: 'arraybuffer', timeout: MEDIA_TIMEOUT,
    maxContentLength: MAX_VIDEO_BYTES, maxBodyLength: MAX_VIDEO_BYTES,
    headers: { 'User-Agent': 'Mozilla/5.0' }
  });
  const buffer = Buffer.from(response.data || []);
  const mime = String(response.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (!buffer.length) throw new Error('The provider returned an empty video file.');
  if (buffer.length > MAX_VIDEO_BYTES) throw new Error('Video exceeds the 50 MB limit.');
  if (mime.includes('text/html') || mime.includes('application/json')) {
    throw new Error('The provider returned an error page instead of a video.');
  }
  return buffer;
}

function clean(value) {
  return String(value || 'Unknown').replace(/[\r\n]+/g, ' ').trim().slice(0, 180);
}

module.exports = {
  commands: ['ytv2'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const url = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
    if (!/^https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\//i.test(url)) {
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE VIDEO', ['Usage: .ytv2 <YouTube URL>', 'Example: .ytv2 https://youtu.be/PtFMh6Tccag'], footer)
      }, { quoted: msg });
      return;
    }
    await socket.sendMessage(from, { react: { text: '📥', key: msg.key } });
    try {
      const result = await getYouTubeVideo(url, 'ytv2');
      const video = await downloadVideo(result.downloadUrl);
      const caption = redDragon('YOUTUBE VIDEO', ['Title: ' + clean(result.title), 'Provider: ' + result.provider, 'Download complete.'], footer);
      try {
        await socket.sendMessage(from, { video, mimetype: 'video/mp4', caption }, { quoted: msg });
      } catch (sendError) {
        console.warn('[YTV2] Video message failed; sending as document:', sendError.message);
        await socket.sendMessage(from, {
          document: video, mimetype: 'video/mp4',
          fileName: cleanFileName(result.title + '.mp4', 'red-dragon-video.mp4'),
          caption
        }, { quoted: msg });
      }
    } catch (error) {
      console.error('[YTV2] Download failed:', error.message);
      await socket.sendMessage(from, { text: redDragon('YOUTUBE DOWNLOAD FAILED', [error.message], footer) }, { quoted: msg });
    }
  }
};
