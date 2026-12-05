'use strict';

const axios = require('axios');
const { redDragon, cleanFileName } = require('../lib/response-style');
const { getYouTubeVideo } = require('../lib/youtube-downloader');

const API_URL = 'https://api.siputzx.my.id/api/d/ytmp4';
const API_TIMEOUT = 25000;
const MEDIA_TIMEOUT = 60000;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

function isHttpUrl(value) {
  return typeof value === 'string' && /^https?:\/\//i.test(value);
}

function findVideoUrl(value, depth = 0, parentKey = '') {
  if (depth > 9 || value == null) return null;
  if (typeof value === 'string') {
    return isHttpUrl(value) && !/(thumb|thumbnail|image|avatar|preview)/i.test(parentKey) ? value : null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findVideoUrl(item, depth + 1, parentKey);
      if (found) return found;
    }
    return null;
  }
  if (typeof value !== 'object') return null;
  const keys = ['video', 'videoUrl', 'video_url', 'downloadUrl', 'download_url', 'download', 'url', 'mp4', 'hd', 'sd', 'link'];
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(value, key)) {
      const found = findVideoUrl(value[key], depth + 1, key);
      if (found) return found;
    }
  }
  for (const [key, child] of Object.entries(value)) {
    if (!keys.includes(key)) {
      const found = findVideoUrl(child, depth + 1, key);
      if (found) return found;
    }
  }
  return null;
}

function findTitle(value, depth = 0) {
  if (!value || typeof value !== 'object' || depth > 6) return '';
  for (const key of ['title', 'videoTitle', 'name']) {
    if (typeof value[key] === 'string' && value[key].trim()) return value[key];
  }
  for (const key of ['result', 'data', 'video', 'media']) {
    const found = findTitle(value[key], depth + 1);
    if (found) return found;
  }
  return '';
}

async function getVideoInfo(url) {
  const response = await axios.get(API_URL, {
    params: { url }, timeout: API_TIMEOUT, validateStatus: () => true,
    headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' }
  });
  if (response.status >= 400 || response.data?.success === false || response.data?.status === false) {
    throw new Error(response.data?.message || response.data?.error || 'Video API rejected the request.');
  }
  const downloadUrl = findVideoUrl(response.data);
  if (!downloadUrl) throw new Error('YTV1 returned no direct video URL. The API response format may have changed.');
  return { downloadUrl, title: findTitle(response.data) || 'YouTube video' };
}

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
  commands: ['ytv1'],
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
      const result = await getYouTubeVideo(url, 'ytv1');
      const video = await downloadVideo(result.downloadUrl);
      const caption = redDragon('YOUTUBE VIDEO', ['Title: ' + clean(result.title), 'Provider: ' + result.provider, 'Download complete.'], footer);
      try {
        await socket.sendMessage(from, { video, mimetype: 'video/mp4', caption }, { quoted: msg });
      } catch (sendError) {
        console.warn('[YTV1] Video message failed; sending as document:', sendError.message);
        await socket.sendMessage(from, {
          document: video, mimetype: 'video/mp4',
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
