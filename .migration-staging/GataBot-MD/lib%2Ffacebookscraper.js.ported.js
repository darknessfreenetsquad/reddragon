'use strict';

/**
 * Facebook video/audio link extraction through fdownloader.net.
 * Adapted from GataBot-MD/lib/facebookscraper.js, originally credited to
 * ANIMXSCANS, reyendymion, and bochilTeam.
 *
 * The library returns direct media URLs; callers are responsible for any
 * subsequent media download and for respecting applicable terms and rights.
 */

const cheerio = require('cheerio');

const REQUEST_TIMEOUT_MS = 25000;
const DEFAULT_HEADERS = {
  accept: '*/*',
  'accept-encoding': 'gzip, deflate, br',
  'accept-language': 'en-US,en;q=0.9',
  'sec-ch-ua': '"Google Chrome";v="117", "Not;A=Brand";v="8", "Chromium";v="117"',
  'sec-ch-ua-mobile': '?0',
  'sec-fetch-dest': 'empty',
  'sec-fetch-mode': 'cors',
  'sec-fetch-site': 'same-origin',
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/117.0.0.0 Safari/537.36'
};

function requireHttpsUrl(value, label = 'URL') {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new TypeError(`${label} must be a valid URL.`);
  }
  if (parsed.protocol !== 'https:') throw new TypeError(`${label} must use HTTPS.`);
  return parsed;
}

function requireFacebookUrl(value) {
  const parsed = requireHttpsUrl(value, 'Facebook video URL');
  const host = parsed.hostname.toLowerCase();
  if (!(host === 'facebook.com' || host.endsWith('.facebook.com') || host === 'fb.watch')) {
    throw new TypeError('Only Facebook and fb.watch URLs are supported.');
  }
  return parsed.href;
}

function requireDownloaderUrl(value, label) {
  const parsed = requireHttpsUrl(value, label);
  const host = parsed.hostname.toLowerCase();
  if (!(host === 'fdownloader.net' || host.endsWith('.fdownloader.net'))) {
    throw new Error(`The downloader returned an unexpected ${label.toLowerCase()} host.`);
  }
  return parsed.href;
}

async function request(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    redirect: 'error'
  });
  if (!response.ok) throw new Error(`Downloader request failed with HTTP ${response.status}.`);
  return response;
}

function readAssignment(html, name, separator = '=') {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`${escapedName}\\s*${separator}\\s*(["'])(.*?)\\1`).exec(html);
  if (!match) throw new Error(`The downloader page did not contain ${name}.`);
  return match[2];
}

function requireHttpUrl(value, label) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`The downloader did not provide a valid ${label}.`);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`The downloader did not provide a valid ${label}.`);
  }
  return parsed.href;
}

/** Resolve a Facebook URL into thumbnail, video, and audio download choices. */
async function facebookdl(url) {
  const facebookUrl = requireFacebookUrl(url);
  const landingPage = await request('https://fdownloader.net/es', {
    headers: DEFAULT_HEADERS
  });
  const landingHtml = await landingPage.text();
  const searchUrl = requireDownloaderUrl(readAssignment(landingHtml, 'k_url_search'), 'search URL');
  const form = new URLSearchParams({
    k_exp: readAssignment(landingHtml, 'k_exp'),
    k_token: readAssignment(landingHtml, 'k_token'),
    q: facebookUrl,
    lang: 'en',
    web: 'fdownloader.net',
    v: 'v2',
    w: ''
  });

  const searchResponse = await request(searchUrl, {
    method: 'POST',
    headers: {
      ...DEFAULT_HEADERS,
      'content-type': 'application/x-www-form-urlencoded',
      referer: 'https://fdownloader.net/'
    },
    body: form.toString()
  });
  const data = await searchResponse.json();
  if (typeof data?.data !== 'string') throw new Error('The downloader returned an unexpected response.');

  const $ = cheerio.load(data.data);
  const thumbnail = requireHttpUrl($('.thumbnail > .image-fb > img').attr('src'), 'thumbnail URL');
  const duration = $('.content > .clearfix > p').text().trim() || undefined;

  const video = $('table.table').eq(0).find('tbody > tr').map((_, element) => {
    const $cells = $(element).find('td');
    const quality = $cells.eq(0).text().trim();
    const mediaUrl = $cells.eq(2).find('a').attr('href');
    if (!mediaUrl) return null;
    const downloadUrl = requireHttpUrl(mediaUrl, 'video URL');
    return { quality, download: async () => downloadUrl };
  }).toArray().filter(Boolean);

  const audioUrl = requireHttpUrl($('#audioUrl').attr('value'), 'audio URL');
  const audio = [{ quality: '7kbps', download: async () => audioUrl }];

  return { thumbnail, duration, video, audio };
}

/** Submit conversion parameters to a downloader endpoint returned by facebookdl. */
async function convert(url, v_id, ftype, videoUrl, videoType, videoCodec, audioUrl, audioType, fquality, fname, exp, token) {
  const target = requireDownloaderUrl(url, 'conversion URL');
  const form = new URLSearchParams({
    ftype: String(ftype ?? ''),
    v_id: String(v_id ?? ''),
    videoUrl: String(videoUrl ?? ''),
    videoType: String(videoType ?? ''),
    videoCodec: String(videoCodec ?? ''),
    audioUrl: String(audioUrl ?? ''),
    audioType: String(audioType ?? ''),
    fquality: String(fquality ?? ''),
    fname: String(fname ?? ''),
    exp: String(exp ?? ''),
    token: String(token ?? ''),
    cv: 'v2'
  });
  const response = await request(target, {
    method: 'POST',
    headers: { ...DEFAULT_HEADERS, 'content-type': 'application/x-www-form-urlencoded' },
    body: form.toString()
  });
  return response.text();
}

module.exports = { facebookdl, convert };
