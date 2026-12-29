'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

// Reuse the image-search providers already used by this project.
const IMAGE_APIS = [
  'https://aemt.uk.to/googleimage',
  'https://meitang.xyz/googleimage',
  'https://btch.us.kg/googleimage',
  'https://api.tioo.eu.org/googleimage'
];
const API_TIMEOUT = 25000;
const IMAGE_TIMEOUT = 45000;
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_RESULTS = 30;

function collectImageUrls(value, output = [], seen = new Set(), depth = 0) {
  if (!value || depth > 8 || output.length >= MAX_RESULTS) return output;
  if (Array.isArray(value)) {
    for (const item of value) collectImageUrls(item, output, seen, depth + 1);
    return output;
  }
  if (typeof value !== 'object') return output;

  for (const [key, child] of Object.entries(value)) {
    if (typeof child === 'string' && /^https?:\/\//i.test(child) &&
        /(image|img|photo|thumbnail|thumb|original|url)/i.test(key)) {
      if (!seen.has(child)) {
        seen.add(child);
        output.push(child);
      }
    } else if (child && typeof child === 'object') {
      collectImageUrls(child, output, seen, depth + 1);
    }
  }
  return output;
}

async function searchImages(query) {
  let lastError;
  for (const endpoint of IMAGE_APIS) {
    try {
      const response = await axios.get(endpoint, {
        params: { query },
        timeout: API_TIMEOUT,
        validateStatus: () => true,
        headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' }
      });
      if (response.status >= 400 || response.data?.success === false || response.data?.status === false) {
        throw new Error('The image provider rejected the search.');
      }
      const urls = collectImageUrls(response.data);
      if (urls.length) return urls;
      lastError = new Error('The image provider returned no usable results.');
    } catch (error) {
      lastError = error;
      console.warn('[WALLPAPER] Search provider failed:', endpoint, error.message);
    }
  }
  throw lastError || new Error('No image provider is available.');
}

async function downloadImage(url) {
  const parsed = new URL(url);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('The provider returned an unsupported image link.');
  }
  const response = await axios.get(url, {
    responseType: 'arraybuffer',
    timeout: IMAGE_TIMEOUT,
    maxContentLength: MAX_IMAGE_BYTES,
    maxBodyLength: MAX_IMAGE_BYTES,
    headers: { 'User-Agent': 'Mozilla/5.0' }
  });
  const mime = String(response.headers?.['content-type'] || '')
    .split(';')[0].trim().toLowerCase();
  const buffer = Buffer.from(response.data || []);
  if (!buffer.length || buffer.length > MAX_IMAGE_BYTES || !mime.startsWith('image/')) {
    throw new Error('The selected result was not a valid image.');
  }
  return buffer;
}

module.exports = {
  commands: ['wp', 'wallpaper', 'wallpaper2'],
  async run(ctx) {
    const { socket, from, msg, args, prefix, footer } = ctx;
    const query = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();

    if (!query) {
      await socket.sendMessage(from, {
        text: redDragon('WALLPAPER SEARCH', [
          `Usage: ${prefix || '.'}wallpaper <search query>`,
          `Example: ${prefix || '.'}wallpaper cat`
        ], footer)
      }, { quoted: msg });
      return;
    }
    if (query.length > 200) {
      await socket.sendMessage(from, {
        text: redDragon('SEARCH QUERY TOO LONG', ['Please keep the query under 200 characters.'], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const urls = await searchImages(query);
      const selectedUrl = urls[Math.floor(Math.random() * urls.length)];
      const image = await downloadImage(selectedUrl);
      await socket.sendMessage(from, {
        image,
        caption: redDragon('WALLPAPER SEARCH', [
          `Search: ${query}`,
          `Selected one image from ${urls.length} result${urls.length === 1 ? '' : 's'}.`
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      console.warn('[WALLPAPER] Search failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('WALLPAPER SEARCH FAILED', [
          'No image could be retrieved. Please try again later or use .img for general image search.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
