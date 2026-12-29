'use strict';

const axios = require('axios');
const cheerio = require('cheerio');

const SEARCH_ENDPOINT = 'https://lovetik.com/api/ajax/search';
const IMAGE_ENDPOINT = 'https://dlpanda.com/es';
const IMAGE_TOKEN = 'G7eRpMaa';
const REQUEST_TIMEOUT_MS = 15000;
const MAX_QUERY_LENGTH = 4096;

function clean(data) {
  const value = String(data ?? '').replace(/<br\s*\/?\s*>/gi, '\n');
  return value.replace(/<[^>]*>/g, '');
}

function normalizeMediaLink(value) {
  if (typeof value !== 'string' || !value.trim()) return '';

  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.href;
  } catch {
    return '';
  }
}

function validateTikTokUrl(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new TypeError('A TikTok URL is required.');
  }

  let parsed;
  try {
    parsed = new URL(value.trim());
  } catch {
    throw new TypeError('A valid TikTok URL is required.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
    !(hostname === 'tiktok.com' || hostname.endsWith('.tiktok.com'))
  ) {
    throw new TypeError('Only TikTok URLs are supported.');
  }

  return parsed;
}

async function Tiktok(query) {
  if (typeof query !== 'string' || !query.trim()) {
    throw new TypeError('A TikTok URL is required.');
  }
  if (query.length > MAX_QUERY_LENGTH) {
    throw new RangeError('The TikTok URL is too long.');
  }

  const response = await axios.post(
    SEARCH_ENDPOINT,
    new URLSearchParams({ query: query.trim() }).toString(),
    {
      timeout: REQUEST_TIMEOUT_MS,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
    }
  );

  const data = response?.data;
  if (!data || typeof data !== 'object') {
    throw new Error('The TikTok download service returned an invalid response.');
  }

  const links = Array.isArray(data.links) ? data.links : [];
  return {
    creator: 'YNTKTS',
    title: clean(data.desc),
    author: clean(data.author),
    nowm: normalizeMediaLink(links[0]?.a),
    watermark: normalizeMediaLink(links[1]?.a),
    audio: normalizeMediaLink(links[2]?.a),
    thumbnail: normalizeMediaLink(data.cover)
  };
}

async function ttimg(link) {
  try {
    const parsedLink = validateTikTokUrl(link);
    const requestUrl = new URL(IMAGE_ENDPOINT);
    requestUrl.search = new URLSearchParams({
      url: parsedLink.href,
      token: IMAGE_TOKEN
    }).toString();

    const response = await axios.get(requestUrl.href, {
      timeout: REQUEST_TIMEOUT_MS,
      responseType: 'text'
    });
    const $ = cheerio.load(response.data || '');
    const images = [];

    $('div.col-md-12 > img').each((index, element) => {
      const src = $(element).attr('src');
      if (!src) return;

      try {
        const imageUrl = new URL(src, IMAGE_ENDPOINT);
        if (imageUrl.protocol === 'https:' || imageUrl.protocol === 'http:') {
          images.push(imageUrl.href);
        }
      } catch {
        // Skip malformed image URLs returned by the third-party page.
      }
    });

    if (images.length === 0) {
      return { data: '*[!] No images were found at the provided link.*' };
    }

    return { data: images };
  } catch (error) {
    // Do not log the submitted URL or third-party response contents.
    console.error('TikTok image lookup failed:', error?.message || 'Unknown error');
    return { data: '*[!] The page did not respond. Please try again later.*' };
  }
}

module.exports = { Tiktok, ttimg };
