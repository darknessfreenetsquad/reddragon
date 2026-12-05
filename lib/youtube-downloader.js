'use strict';

const axios = require('axios');

const PROVIDERS = {
  ytv1: [
    { name: 'Siputzx', url: 'https://api.siputzx.my.id/api/d/ytmp4', method: 'get' },
    { name: 'BTCH', url: 'https://btch.us.kg/download/ytdl', method: 'get' },
    { name: 'OmegaTech', url: 'https://omegatech-api.dixonomega.tech/downloader/all', method: 'get' }
  ],
  ytv2: [
    { name: 'BTCH', url: 'https://btch.us.kg/download/ytdl', method: 'get' },
    { name: 'Siputzx', url: 'https://api.siputzx.my.id/api/d/ytmp4', method: 'get' },
    { name: 'OmegaTech', url: 'https://omegatech-api.dixonomega.tech/downloader/all', method: 'get' }
  ]
};

const VIDEO_KEYS = new Set([
  'video', 'video_url', 'videourl', 'download', 'download_url',
  'downloadurl', 'download_link', 'downloadlink', 'mp4', 'hd',
  'sd', 'url', 'link', 'directurl', 'direct_url'
]);
const BAD_KEYS = /thumb|thumbnail|image|avatar|preview|cover|poster|channel|profile/i;

function findVideoUrl(data) {
  const candidates = [];
  const seen = new Set();

  function walk(value, parentKey = '', depth = 0) {
    if (depth > 10 || value == null) return;
    if (typeof value === 'string') {
      if (/^https?:\/\//i.test(value) && !BAD_KEYS.test(parentKey) && !seen.has(value)) {
        seen.add(value);
        const key = parentKey.toLowerCase().replace(/[^a-z]/g, '');
        const score = VIDEO_KEYS.has(key) ? 10 : 0;
        candidates.push({ url: value, score });
      }
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) walk(item, parentKey, depth + 1);
      return;
    }
    if (typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) {
        if (BAD_KEYS.test(key)) continue;
        walk(child, key, depth + 1);
      }
    }
  }

  walk(data);
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.url || null;
}

function findTitle(data, depth = 0) {
  if (!data || typeof data !== 'object' || depth > 8) return '';
  for (const key of ['title', 'videoTitle', 'video_title', 'name']) {
    if (typeof data[key] === 'string' && data[key].trim()) return data[key].trim();
  }
  for (const key of ['data', 'result', 'video', 'media', 'metadata']) {
    const value = findTitle(data[key], depth + 1);
    if (value) return value;
  }
  return '';
}

async function callProvider(provider, url) {
  const response = await axios.get(provider.url, {
    params: { url },
    timeout: 30000,
    validateStatus: () => true,
    headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 RedDragonBot/1.0' }
  });

  if (response.status >= 400) {
    throw new Error(`HTTP ${response.status}`);
  }
  const data = response.data;
  if (!data || typeof data !== 'object' || data.success === false || data.status === false || data.error) {
    throw new Error(data?.message || data?.error || 'Provider rejected the URL');
  }
  const downloadUrl = findVideoUrl(data);
  if (!downloadUrl) throw new Error('No video URL in provider response');
  return { downloadUrl, title: findTitle(data) || 'YouTube video', provider: provider.name };
}

async function getYouTubeVideo(url, mode = 'ytv1') {
  const providers = PROVIDERS[mode] || PROVIDERS.ytv1;
  const failures = [];
  for (const provider of providers) {
    try {
      return await callProvider(provider, url);
    } catch (error) {
      failures.push(`${provider.name}: ${error.message}`);
      console.warn(`[${mode.toUpperCase()}] ${provider.name} failed:`, error.message);
    }
  }
  throw new Error('All YouTube providers failed. ' + failures.join(' | ').slice(0, 500));
}

module.exports = { getYouTubeVideo };
