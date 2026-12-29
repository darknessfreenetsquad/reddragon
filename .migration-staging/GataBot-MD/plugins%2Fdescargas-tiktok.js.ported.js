'use strict';

const axios = require('axios');
const cheerio = require('cheerio');
const { redDragon } = require('../lib/response-style');

const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const REQUEST_TIMEOUT = 25000;
const TIKTOK_URL_PATTERN = /(?:https?:\/\/)?(?:www\.|vm\.|vt\.|m\.)?tiktok\.com\/[^\s]+/i;

function getTikTokUrl(input) {
  const match = String(input || '').match(TIKTOK_URL_PATTERN);
  if (!match) return null;

  const candidate = match[0].replace(/[)\]}>,.!?]+$/, '');
  try {
    const url = new URL(/^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`);
    const host = url.hostname.toLowerCase();
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    if (host !== 'tiktok.com' && !host.endsWith('.tiktok.com')) return null;
    if (url.pathname === '/') return null;
    return url.toString();
  } catch {
    return null;
  }
}

function getHttpsMediaUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

async function getDorratzVideo(url) {
  const response = await axios.get('https://api.dorratz.com/v2/tiktok-dl', {
    params: { url },
    timeout: REQUEST_TIMEOUT,
    headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' }
  });
  const data = response.data;
  const videoUrl = getHttpsMediaUrl(data?.data?.media?.org);
  if (!data?.status || !videoUrl) throw new Error('Dorratz returned no downloadable video.');
  return {
    videoUrl,
    author: typeof data.data.author?.nickname === 'string' ? data.data.author.nickname : ''
  };
}

// Retain the source plugin's TikDown fallback, using bounded requests and validated HTTPS media URLs.
async function getTikDownVideo(url) {
  const page = await axios.get('https://tikdown.org/id', {
    timeout: REQUEST_TIMEOUT,
    maxContentLength: 2 * 1024 * 1024,
    headers: { 'User-Agent': 'Mozilla/5.0' }
  });
  const $ = cheerio.load(page.data);
  const token = $('#download-form > input[type="hidden"]').eq(1).attr('value');
  if (!token) throw new Error('TikDown did not provide a download token.');

  const body = new URLSearchParams({ url, _token: token }).toString();
  const result = await axios.post('https://tikdown.org/getAjax?', body, {
    timeout: REQUEST_TIMEOUT,
    maxContentLength: 4 * 1024 * 1024,
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'User-Agent': 'Mozilla/5.0'
    }
  });
  if (!result.data?.status || typeof result.data.html !== 'string') {
    throw new Error('TikDown did not return a video.');
  }

  const videoHref = cheerio.load(result.data.html)('div.download-links > div:nth-child(1) > a').attr('href');
  const videoUrl = getHttpsMediaUrl(videoHref);
  if (!videoUrl) throw new Error('TikDown returned an invalid video link.');
  return { videoUrl, author: '' };
}

async function downloadVideo(url) {
  const providers = [getDorratzVideo, getTikDownVideo];
  let lastError;
  for (const provider of providers) {
    try {
      const result = await provider(url);
      const response = await axios.get(result.videoUrl, {
        responseType: 'arraybuffer',
        timeout: 60000,
        maxContentLength: MAX_VIDEO_BYTES,
        maxBodyLength: MAX_VIDEO_BYTES,
        headers: { 'User-Agent': 'Mozilla/5.0' }
      });
      const buffer = Buffer.from(response.data || []);
      const mime = String(response.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (!buffer.length) throw new Error('The provider returned an empty file.');
      if (buffer.length > MAX_VIDEO_BYTES) throw new Error('The video exceeds the 50 MB limit.');
      if (mime.includes('text/html') || mime.includes('application/json')) {
        throw new Error('The provider returned an error page instead of a video.');
      }
      return { buffer, mime, author: result.author };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error('No provider returned a downloadable video.');
}

module.exports = {
  // The original aliases collide with plugins/social-downloaders.js; these numbered variants are unique.
  commands: ['tt2', 'tiktok2', 'ttdl2', 'tiktokdl2', 'ttnowm2', 'tiktoknowm2'],
  async run(ctx) {
    const { socket, from, msg, args, prefix = '.', footer } = ctx;
    const input = Array.isArray(args) ? args.join(' ') : String(args || '');
    const url = getTikTokUrl(input);

    if (!url) {
      await socket.sendMessage(from, {
        text: redDragon('TIKTOK DOWNLOADER', [
          `Usage: ${prefix}tiktok2 <TikTok URL>`,
          'Provide a valid TikTok video link.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, { react: { text: '📥', key: msg.key } });
    try {
      const result = await downloadVideo(url);
      const caption = redDragon('TIKTOK DOWNLOAD', [
        'Download complete.',
        result.author ? `Creator: ${result.author}` : 'Video attached.'
      ], footer);
      await socket.sendMessage(from, {
        video: result.buffer,
        mimetype: result.mime.startsWith('video/') ? result.mime : 'video/mp4',
        caption
      }, { quoted: msg });
    } catch (error) {
      console.error('TikTok downloader error:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('TIKTOK DOWNLOAD FAILED', [
          'The video could not be downloaded. The link may be private or unsupported, or the providers may be unavailable.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
