'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

const IMAGE_APIS = [
  'https://aemt.uk.to/googleimage',
  'https://meitang.xyz/googleimage',
  'https://btch.us.kg/googleimage',
  'https://api.tioo.eu.org/googleimage'
];
const TIMEOUT = 25000;
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

function collectImageUrls(value, output = [], seen = new Set(), depth = 0) {
  if (!value || depth > 8 || output.length >= 30) return output;
  if (Array.isArray(value)) {
    for (const item of value) collectImageUrls(item, output, seen, depth + 1);
    return output;
  }
  if (typeof value !== 'object') return output;
  for (const [key, child] of Object.entries(value)) {
    if (typeof child === 'string' && /^https?:\/\//i.test(child) && /(image|img|photo|thumbnail|thumb|original|url)/i.test(key)) {
      if (!seen.has(child)) { seen.add(child); output.push(child); }
    } else if (child && typeof child === 'object') {
      collectImageUrls(child, output, seen, depth + 1);
    }
  }
  return output;
}

async function searchImages(query, count) {
  let lastError;
  for (const endpoint of IMAGE_APIS) {
    try {
      const response = await axios.get(endpoint, {
        params: { query }, timeout: TIMEOUT, validateStatus: () => true,
        headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' }
      });
      if (response.status >= 400 || response.data?.success === false || response.data?.status === false) {
        throw new Error(response.data?.message || response.data?.error || 'Image API rejected the request.');
      }
      const urls = collectImageUrls(response.data).slice(0, count);
      if (urls.length) return urls;
      lastError = new Error('Provider returned no image URLs.');
    } catch (error) {
      lastError = error;
      console.warn('[IMG] Provider failed:', endpoint, error.message);
    }
  }
  throw lastError || new Error('All image providers failed.');
}

module.exports = {
  commands: ['img'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const input = Array.isArray(args) ? [...args] : String(args || '').split(/\s+/).filter(Boolean);
    const count = input.length > 1 && /^\d+$/.test(input[input.length - 1]) ? Number(input.pop()) : 5;
    const query = input.join(' ').trim();
    if (count < 1 || count > 30) {
      await socket.sendMessage(from, { text: '❌ Please choose between 1 and 30 images.' }, { quoted: msg });
      return;
    }
    if (!query) {
      await socket.sendMessage(from, { text: redDragon('GOOGLE IMAGE SEARCH', ['Usage: .img <search query> <number 1-30>', 'Example: .img anime wallpapers 5'], footer) }, { quoted: msg });
      return;
    }
    await socket.sendMessage(from, { react: { text: '🔎', key: msg.key } });
    try {
      const urls = await searchImages(query, count);
      let sent = 0;
      for (const url of urls) {
        try {
          const response = await axios.get(url, {
            responseType: 'arraybuffer', timeout: 60000,
            maxContentLength: MAX_IMAGE_BYTES, maxBodyLength: MAX_IMAGE_BYTES,
            headers: { 'User-Agent': 'Mozilla/5.0' }
          });
          const buffer = Buffer.from(response.data || []);
          const mime = String(response.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
          if (!buffer.length || !mime.startsWith('image/')) continue;
          await socket.sendMessage(from, {
            image: buffer,
            caption: sent === 0 ? redDragon('GOOGLE IMAGES', ['Search: ' + query.slice(0, 180), 'Results: ' + urls.length], footer) : undefined
          }, { quoted: msg });
          sent += 1;
        } catch (error) {
          console.warn('[IMG] Image download failed:', error.message);
        }
      }
      if (!sent) throw new Error('Results were found, but none could be downloaded as an image.');
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('IMAGE SEARCH FAILED', [error.message], footer) }, { quoted: msg });
    }
  }
};
