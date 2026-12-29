'use strict';

const axios = require('axios');
const { redDragon } = require('../../lib/response-style');

const IMAGE_APIS = [
  'https://aemt.uk.to/googleimage',
  'https://meitang.xyz/googleimage',
  'https://btch.us.kg/googleimage',
  'https://api.tioo.eu.org/googleimage'
];
const SEARCH_TIMEOUT_MS = 20000;
const DOWNLOAD_TIMEOUT_MS = 30000;
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_QUERY_LENGTH = 200;

const BLOCKED_QUERY_TERMS = [
  'porn', 'pornography', 'xxx', 'nsfw', 'hentai', 'rule34', 'blowjob',
  'bestiality', 'zoophilia', 'necrophilia', 'pedophilia', 'rape', 'sexual abuse',
  'desnudo', 'desnuda', 'desnudos', 'desnudas', 'pornografia', 'pornografía',
  'pornografia infantil', 'pornografía infantil', 'zoofilia', 'pedofilia',
  'violacion', 'violación', 'sexo', 'sex', 'nude', 'nudes', 'naked', 'underage',
  'child porn', 'minor porn', 'niña desnuda', 'niño desnudo', 'niñas desnudas',
  'niños desnudos', 'niña siendo abusada', 'niña siendo abusada sexualmente',
  'niñas siendo abusadas', 'child sexual abuse'
];

function isBlockedQuery(query) {
  const normalized = query.normalize('NFKC').toLocaleLowerCase('en');
  return BLOCKED_QUERY_TERMS.some((term) => normalized.includes(term));
}

function collectImageUrls(value, output = [], seen = new Set(), depth = 0) {
  if (!value || depth > 8 || output.length >= 30) return output;
  if (Array.isArray(value)) {
    for (const item of value) collectImageUrls(item, output, seen, depth + 1);
    return output;
  }
  if (typeof value !== 'object') return output;

  for (const [key, child] of Object.entries(value)) {
    if (typeof child === 'string' && /^https:\/\//i.test(child) && /(image|img|photo|thumbnail|thumb|original|url)/i.test(key)) {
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

function isAllowedImageUrl(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return url.protocol === 'https:' && host !== 'localhost' &&
      !host.endsWith('.localhost') && !host.endsWith('.local') &&
      !host.endsWith('.internal') && !/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) &&
      !host.startsWith('[');
  } catch {
    return false;
  }
}

async function searchImage(query) {
  let lastError;
  for (const endpoint of IMAGE_APIS) {
    try {
      const response = await axios.get(endpoint, {
        params: { query },
        timeout: SEARCH_TIMEOUT_MS,
        maxContentLength: 2 * 1024 * 1024,
        headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' }
      });
      if (response.data?.success === false || response.data?.status === false) {
        throw new Error('Image provider rejected the query.');
      }
      const urls = collectImageUrls(response.data).filter(isAllowedImageUrl);
      if (urls.length) return urls[Math.floor(Math.random() * urls.length)];
      lastError = new Error('The image provider returned no usable results.');
    } catch (error) {
      lastError = error;
      console.warn('[GIMAGE2] Search provider failed:', endpoint, error.message);
    }
  }
  throw lastError || new Error('All image providers failed.');
}

module.exports = {
  commands: ['gimage2'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const query = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();

    if (!query) {
      await socket.sendMessage(from, {
        text: redDragon('GOOGLE IMAGE SEARCH', [
          'Usage: .gimage2 <search query>',
          'Example: .gimage2 red panda'
        ], footer)
      }, { quoted: msg });
      return;
    }
    if (query.length > MAX_QUERY_LENGTH) {
      await socket.sendMessage(from, {
        text: redDragon('IMAGE SEARCH', [`Please keep the search query to ${MAX_QUERY_LENGTH} characters or fewer.`], footer)
      }, { quoted: msg });
      return;
    }
    if (isBlockedQuery(query)) {
      await socket.sendMessage(from, {
        text: redDragon('IMAGE SEARCH', ['Searches for explicit sexual content or sexual content involving minors are not allowed.'], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const imageUrl = await searchImage(query);
      const response = await axios.get(imageUrl, {
        responseType: 'arraybuffer',
        timeout: DOWNLOAD_TIMEOUT_MS,
        maxContentLength: MAX_IMAGE_BYTES,
        maxBodyLength: MAX_IMAGE_BYTES,
        headers: { 'User-Agent': 'Mozilla/5.0' }
      });
      const buffer = Buffer.from(response.data || []);
      const mime = String(response.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (!buffer.length || !mime.startsWith('image/')) {
        throw new Error('The selected result was not a downloadable image.');
      }

      await socket.sendMessage(from, {
        image: buffer,
        caption: redDragon('GOOGLE IMAGES', [`Search: ${query.slice(0, 180)}`], footer)
      }, { quoted: msg });
    } catch (error) {
      console.warn('[GIMAGE2] Image search failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('IMAGE SEARCH FAILED', ['The search provider failed or returned no downloadable image. Please try again later.'], footer)
      }, { quoted: msg });
    }
  }
};
