'use strict';

const axios = require('axios');
const { redDragon, cleanFileName } = require('../lib/response-style');
const IMAGE_APIS = ['https://aemt.uk.to/googleimage', 'https://meitang.xyz/googleimage', 'https://btch.us.kg/googleimage', 'https://api.tioo.eu.org/googleimage'];
const YTV1_API = 'https://api.siputzx.my.id/api/d/ytmp4';
const YTV2_API = 'https://btch.us.kg/download/ytdl';
const API_TIMEOUT = 25000, MEDIA_TIMEOUT = 60000;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024, MAX_IMAGE_BYTES = 12 * 1024 * 1024;

function clean(value, fallback = 'Unknown') { return String(value ?? fallback).replace(/[\r\n]+/g, ' ').trim().slice(0, 180); }
function isHttpUrl(value) { return typeof value === 'string' && /^https?:\/\//i.test(value); }
function collectImageUrls(value, output = [], seen = new Set(), depth = 0) {
  if (!value || depth > 8 || output.length >= 30) return output;
  if (Array.isArray(value)) { for (const item of value) collectImageUrls(item, output, seen, depth + 1); return output; }
  if (typeof value !== 'object') return output;
  for (const [key, child] of Object.entries(value)) {
    if (isHttpUrl(child) && /(image|img|photo|thumbnail|thumb|original|url)/i.test(key)) { if (!seen.has(child)) { seen.add(child); output.push(child); } }
    else if (child && typeof child === 'object') collectImageUrls(child, output, seen, depth + 1);
  }
  return output;
}
function findVideoUrl(value, depth = 0, parentKey = '') {
  if (depth > 9 || value == null) return null;
  if (typeof value === 'string') return isHttpUrl(value) && !/(thumb|thumbnail|image|avatar|preview)/i.test(parentKey) ? value : null;
  if (Array.isArray(value)) { for (const item of value) { const found = findVideoUrl(item, depth + 1, parentKey); if (found) return found; } return null; }
  if (typeof value !== 'object') return null;
  const keys = ['video', 'videoUrl', 'video_url', 'downloadUrl', 'download_url', 'download', 'url', 'mp4', 'hd', 'sd', 'link'];
  for (const key of keys) if (Object.prototype.hasOwnProperty.call(value, key)) { const found = findVideoUrl(value[key], depth + 1, key); if (found) return found; }
  for (const [key, child] of Object.entries(value)) if (!keys.includes(key)) { const found = findVideoUrl(child, depth + 1, key); if (found) return found; }
  return null;
}
function findTitle(value, depth = 0) {
  if (!value || typeof value !== 'object' || depth > 6) return '';
  for (const key of ['title', 'videoTitle', 'name']) if (typeof value[key] === 'string' && value[key].trim()) return value[key];
  for (const key of ['result', 'data', 'video', 'media']) { const found = findTitle(value[key], depth + 1); if (found) return found; }
  return '';
}
function assertApiSuccess(data, status) { if (status >= 400 || data?.status === false || data?.success === false) throw new Error(clean(data?.message || data?.error || 'The API rejected the request.')); }
async function imageSearch(query, count = 5) {
  let lastError;
  for (const endpoint of IMAGE_APIS) {
    try {
      const response = await axios.get(endpoint, { params: { query }, timeout: API_TIMEOUT, validateStatus: () => true, headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' } });
      assertApiSuccess(response.data, response.status);
      const images = collectImageUrls(response.data).slice(0, count);
      if (images.length) return images;
      lastError = new Error('This image provider returned no image URLs.');
    } catch (error) { lastError = error; console.warn('[IMG] Provider failed:', endpoint, error.message); }
  }
  throw lastError || new Error('All Google Image providers failed.');
}
async function youtubeDownload(url, provider) {
  const endpoint = provider === 'ytv1' ? YTV1_API : YTV2_API;
  const response = await axios.get(endpoint, { params: { url }, timeout: API_TIMEOUT, validateStatus: () => true, headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' } });
  assertApiSuccess(response.data, response.status);
  const downloadUrl = findVideoUrl(response.data);
  if (!downloadUrl) throw new Error(provider.toUpperCase() + ' returned no direct video URL. Check the API response format.');
  return { downloadUrl, title: findTitle(response.data) || 'YouTube video' };
}
async function downloadVideo(url) {
  const response = await axios.get(url, { responseType: 'arraybuffer', timeout: MEDIA_TIMEOUT, maxContentLength: MAX_VIDEO_BYTES, maxBodyLength: MAX_VIDEO_BYTES, headers: { 'User-Agent': 'Mozilla/5.0' } });
  const buffer = Buffer.from(response.data || []);
  const mime = String(response.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (!buffer.length) throw new Error('The provider returned an empty video file.');
  if (buffer.length > MAX_VIDEO_BYTES) throw new Error('Video exceeds the 50 MB limit.');
  if (mime.includes('text/html') || mime.includes('application/json')) throw new Error('The provider returned an error page instead of a video.');
  return buffer;
}

module.exports = {
  commands: ['img', 'ytv1', 'ytv2'],
  imageSearch, youtubeDownload, collectImageUrls, findVideoUrl,
  async run(ctx) {
    const { socket, from, msg, command, args, footer } = ctx;
    const inputArgs = Array.isArray(args) ? [...args] : String(args || '').split(/\s+/).filter(Boolean);
    if (command === 'img') {
      const count = inputArgs.length > 1 && /^\d+$/.test(inputArgs[inputArgs.length - 1]) ? Number(inputArgs.pop()) : 5;
      const query = inputArgs.join(' ').trim();
      if (count < 1 || count > 30) { await socket.sendMessage(from, { text: '❌ *Invalid number of images.* Please enter a number between 1 and 30.' }, { quoted: msg }); return; }
      if (!query) { await socket.sendMessage(from, { text: redDragon('GOOGLE IMAGE SEARCH', ['Usage: .img <search query> <number 1-30>', 'Example: .img anime wallpapers 5'], footer) }, { quoted: msg }); return; }
      await socket.sendMessage(from, { react: { text: '🔎', key: msg.key } });
      try {
        const images = await imageSearch(query, count); let sent = 0;
        for (const imageUrl of images) {
          try {
            const response = await axios.get(imageUrl, { responseType: 'arraybuffer', timeout: MEDIA_TIMEOUT, maxContentLength: MAX_IMAGE_BYTES, maxBodyLength: MAX_IMAGE_BYTES, headers: { 'User-Agent': 'Mozilla/5.0' } });
            const buffer = Buffer.from(response.data || []);
            const mime = String(response.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
            if (!buffer.length || !mime.startsWith('image/')) continue;
            await socket.sendMessage(from, { image: buffer, caption: sent === 0 ? redDragon('GOOGLE IMAGES', ['Search: ' + clean(query), 'Images: ' + images.length], footer) : undefined }, { quoted: msg }); sent += 1;
          } catch (error) { console.warn('[IMG] Could not send image:', error.message); }
        }
        if (!sent) throw new Error('Search results were found, but none could be downloaded as an image.');
      } catch (error) { await socket.sendMessage(from, { text: redDragon('IMAGE SEARCH FAILED', [error.message], footer) }, { quoted: msg }); }
      return;
    }
    if (command === 'ytv1' || command === 'ytv2') {
      const url = inputArgs.join(' ').trim();
      if (!url || !/^https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\//i.test(url)) { await socket.sendMessage(from, { text: redDragon('YOUTUBE VIDEO', ['Usage: .' + command + ' <YouTube URL>', 'Example: .ytv2 https://youtu.be/PtFMh6Tccag'], footer) }, { quoted: msg }); return; }
      await socket.sendMessage(from, { react: { text: '📥', key: msg.key } });
      try {
        const result = await youtubeDownload(url, command); const video = await downloadVideo(result.downloadUrl);
        const caption = redDragon('YOUTUBE VIDEO', ['Title: ' + clean(result.title), 'Provider: ' + command.toUpperCase(), 'Download complete.'], footer);
        try { await socket.sendMessage(from, { video, mimetype: 'video/mp4', caption }, { quoted: msg }); }
        catch (sendError) { console.warn('[' + command + '] Video message failed; sending as document:', sendError.message); await socket.sendMessage(from, { document: video, mimetype: 'video/mp4', fileName: cleanFileName(result.title + '.mp4', 'red-dragon-video.mp4'), caption }, { quoted: msg }); }
      } catch (error) { console.error('[' + command + '] download failed:', error.message); await socket.sendMessage(from, { text: redDragon('YOUTUBE DOWNLOAD FAILED', [error.message], footer) }, { quoted: msg }); }
    }
  }
};
