'use strict';

const axios = require('axios');
const dfsApi = require('../lib/dfs-api');
const { redDragon } = require('../lib/response-style');

const FACEBOOK_OMEGA_API = 'https://api.omegatech.app/api/download/Facebook';
const FACEBOOK_NEXRAY_API = 'https://api.nexray.eu.cc/downloader/facebook';
const FACEBOOK_TIMEOUT = 30000;
const FACEBOOK_MAX_SIZE = 100 * 1024 * 1024;

function firstUrl(...values) {
  for (const value of values.flat(Infinity)) {
    if (typeof value === 'string' && /^https?:\/\//i.test(value)) return value;
    if (value && typeof value === 'object') {
      const nested = firstUrl(value.url, value.download, value.downloadUrl, value.directUrl, value.hd, value.video, value.video_hd, value.video_sd);
      if (nested) return nested;
    }
  }
  return null;
}

function validateMediaResponse(response, maxBytes = 50 * 1024 * 1024) {
  const buffer = Buffer.from(response?.data || []);
  if (!buffer.length) throw new Error('The provider returned an empty file.');
  if (buffer.length > maxBytes) throw new Error('The downloaded file exceeds the size limit.');

  const mime = String(response?.headers?.['content-type'] || '')
    .split(';')[0].trim().toLowerCase();
  if (mime.includes('text/html') || mime.includes('application/json')) {
    throw new Error('The provider returned an error page instead of media.');
  }
  return { buffer, mime };
}

function getFacebookUrl(text = '') {
  const match = String(text).match(/https?:\/\/(?:www\.|m\.|web\.)?(?:facebook\.com|fb\.watch)\/[^\s]+/i);
  return match ? match[0].replace(/[)\]}>,]+$/, '') : null;
}

function extractFacebookCanonicalUrl(html = '') {
  const source = String(html);
  const patterns = [
    /<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:url["']/i,
    /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i,
    /<link[^>]+href=["']([^"']+)["'][^>]+rel=["']canonical["']/i
  ];

  for (const pattern of patterns) {
    const match = source.match(pattern);
    if (!match) continue;
    const candidate = match[1]
      .replace(/&amp;/gi, '&')
      .replace(/&#x2F;/gi, '/')
      .trim();
    if (/^https?:\/\/(?:www\.|m\.|web\.)?facebook\.com\//i.test(candidate)) {
      return candidate;
    }
  }

  return null;
}

async function resolveFacebookCanonicalUrl(url) {
  if (!/facebook\.com\/share\//i.test(url)) return url;

  try {
    const response = await axios.get(url, {
      timeout: 15000,
      maxRedirects: 5,
      headers: {
        Accept: 'text/html',
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1'
      }
    });
    return extractFacebookCanonicalUrl(response.data) || url;
  } catch (error) {
    console.warn('[FB] Could not resolve share link:', error.message);
    return url;
  }
}

function findFacebookVideoUrl(data) {
  if (!data || typeof data !== 'object') return null;
  const preferred = ['directUrl', 'downloadUrl', 'videoUrl', 'hd', 'sd', 'url'];
  for (const key of preferred) {
    const value = data[key];
    if (typeof value === 'string' && /^https?:\/\//i.test(value) && /\.(mp4|m3u8)(?:\?|$)/i.test(value)) return value;
  }
  if (Array.isArray(data)) {
    for (const item of data) {
      const result = findFacebookVideoUrl(item);
      if (result) return result;
    }
  } else {
    for (const value of Object.values(data)) {
      if (value && typeof value === 'object') {
        const result = findFacebookVideoUrl(value);
        if (result) return result;
      }
    }
  }
  return null;
}

async function getFacebookVideo(url) {
  const canonicalUrl = await resolveFacebookCanonicalUrl(url);
  const candidates = canonicalUrl === url ? [url] : [canonicalUrl, url];

  for (const candidate of candidates) {
    try {
      const response = await axios.post(FACEBOOK_OMEGA_API, { action: 'resolve', url: candidate, quality: 'hd' }, {
        timeout: FACEBOOK_TIMEOUT,
        headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0' }
      });
      const videoUrl = findFacebookVideoUrl(response.data);
      if (videoUrl) return { videoUrl, source: 'OmegaTech' };
    } catch (error) {
      console.warn('[FB] OmegaTech:', error.message);
    }

    try {
      const response = await axios.get(FACEBOOK_NEXRAY_API, {
        params: { url: candidate },
        timeout: FACEBOOK_TIMEOUT,
        headers: { 'User-Agent': 'Mozilla/5.0' }
      });
      const videoUrl = findFacebookVideoUrl(response.data);
      if (videoUrl) return { videoUrl, source: 'NexRay' };
    } catch (error) {
      console.warn('[FB] NexRay:', error.message);
    }

    // Explore Mini's BK9 resolver is a final fallback; prefer HD, then SD.
    try {
      const response = await axios.get('https://bk9.fun/download/videodownloader', {
        params: { input: candidate },
        timeout: FACEBOOK_TIMEOUT,
        headers: { 'User-Agent': 'Mozilla/5.0' }
      });
      const choices = response.data?.video?.videoInfo;
      const selected = Array.isArray(choices)
        ? choices.find(item => /hd/i.test(item?.quality || '')) || choices.find(item => /sd/i.test(item?.quality || ''))
        : null;
      if (typeof selected?.url === 'string' && (selected.url.startsWith('https://') || selected.url.startsWith('http://'))) {
        return { videoUrl: selected.url, source: 'BK9' };
      }
    } catch (error) {
      console.warn('[FB] BK9:', error.message);
    }
  }

  throw new Error('Unable to download this Facebook video. It may be private, login-protected, or unsupported.');
}

async function downloadFacebookVideo(url) {
  const response = await axios.get(url, {
    responseType: 'arraybuffer',
    timeout: 60000,
    maxContentLength: FACEBOOK_MAX_SIZE,
    maxBodyLength: FACEBOOK_MAX_SIZE,
    headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://www.facebook.com/' }
  });
  return validateMediaResponse(response, FACEBOOK_MAX_SIZE).buffer;
}

const providers = {
  fb: {
    aliases: ['fb', 'facebook'],
    endpoints: [
      {
        url: process.env.FACEBOOK_API_ENDPOINT || 'https://api.omegatech.app/api/download/facebook',
        params: input => ({ action: 'download', url: input })
      },
      {
        url: 'https://api.siputzx.my.id/api/download/fb',
        params: input => ({ url: input })
      },
      {
        url: 'https://api.hanggts.xyz/download/facebook',
        params: input => ({ url: input })
      }
    ],
    field: data => firstUrl(data?.data, data?.result, data),
    type: 'video',
    label: 'Facebook'
  },
  instagram: {
    aliases: ['instagram', 'ig'],
    endpoints: [
      { url: 'https://api.siputzx.my.id/api/download/instagram', params: input => ({ url: input }), field: data => firstUrl(data?.result, data?.data, data) },
      { url: 'https://api.neastooid.xyz/api/downloader/igdl', params: input => ({ url: input }), field: data => firstUrl(data?.data?.[0]?.url, data?.result, data?.data, data) },
      { url: 'https://bk9.fun/download/instagram2', params: input => ({ url: input }), field: data => firstUrl(data?.BK9, data?.result, data?.data, data) }
    ],
    type: 'video',
    label: 'Instagram'
  },
  tiktok: {
    aliases: ['tiktok', 'tt'],
    endpoints: [
      { url: 'https://api.siputzx.my.id/api/download/tiktok', params: input => ({ url: input }), field: data => firstUrl(data?.result, data?.data, data) },
      {
        url: 'https://www.tikwm.com/api/',
        method: 'post',
        params: input => ({ url: input, count: 12, cursor: 0, web: 1, hd: 1 }),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', Origin: 'https://www.tikwm.com', Referer: 'https://www.tikwm.com/', 'User-Agent': 'Mozilla/5.0' },
        field: data => {
          const raw = data?.data?.hdplay || data?.data?.play || data?.data?.wmplay;
          if (typeof raw !== 'string') return firstUrl(data?.data, data?.result, data);
          return (raw.startsWith('https://') || raw.startsWith('http://')) ? raw : raw.startsWith('/') ? 'https://www.tikwm.com' + raw : null;
        }
      }
    ],
    type: 'video',
    label: 'TikTok'
  },
  twitter: { aliases: ['twitter', 'tw'], endpoint: 'https://api.siputzx.my.id/api/download/twitter', field: data => firstUrl(data?.result, data?.data, data), type: 'video', label: 'Twitter' },
  pinterest: { aliases: ['pinterest', 'pin'], inspectionOnly: true, type: 'link', label: 'Pinterest' },
  reddit: { aliases: ['reddit', 'rd'], inspectionOnly: true, type: 'link', label: 'Reddit' }
};
const aliases = Object.values(providers).flatMap(provider => provider.aliases);

function findProvider(command) {
  return Object.values(providers).find(provider => provider.aliases.includes(command));
}

module.exports = {
  commands: aliases,
  validateMediaResponse,
  getFacebookUrl,
  extractFacebookCanonicalUrl,
  resolveFacebookCanonicalUrl,
  findFacebookVideoUrl,
  getFacebookVideo,
  downloadFacebookVideo,
  async run(ctx) {
    const { socket, from, msg, command, args, footer } = ctx;
    const provider = findProvider(command);
    const facebookInput = Array.isArray(args) ? args.join(' ') : String(args || '');
    const url = provider === providers.fb
      ? getFacebookUrl(facebookInput) || getFacebookUrl(msg?.message?.conversation || '') || getFacebookUrl(msg?.message?.extendedTextMessage?.text || '')
      : args[0];
    if (!url) {
      await socket.sendMessage(from, { text: redDragon(`${provider.label} DOWNLOADER`, [`Usage: .${command} <url>`], footer) }, { quoted: msg });
      return;
    }
    if (!/^https?:\/\//i.test(url)) {
      await socket.sendMessage(from, { text: redDragon('INVALID URL', ['Use a complete http or https link.'], footer) }, { quoted: msg });
      return;
    }
    if (provider.inspectionOnly) {
      try {
        const { data } = await dfsApi.get('/api/v1/download/inspect', { url }, { protectedRoute: false });
        await socket.sendMessage(from, { text: redDragon(`${provider.label.toUpperCase()} LINK`, [
          `URL: ${data.canonicalUrl || url}`,
          data.metadata?.message || 'Provider-authorized metadata is unavailable for this URL.',
          data.mediaDownload?.message || 'Arbitrary public-URL media downloading is not available.'
        ], footer) }, { quoted: msg });
      } catch (error) {
        await socket.sendMessage(from, { text: redDragon(`${provider.label.toUpperCase()} INSPECTION FAILED`, [error.message], footer) }, { quoted: msg });
      }
      return;
    }
    await socket.sendMessage(from, { react: { text: '📥', key: msg.key } });
    try {
      if (provider === providers.fb) {
        const result = await getFacebookVideo(url);
        const video = await downloadFacebookVideo(result.videoUrl);
        const caption = redDragon('FACEBOOK DOWNLOAD', [
          'Download complete.',
          `Provider: ${result.source}`
        ], footer);
        try {
          await socket.sendMessage(from, {
            video,
            mimetype: 'video/mp4',
            caption
          }, { quoted: msg });
        } catch (videoError) {
          console.warn('Facebook video upload failed; sending MP4 document:', videoError.message);
          await socket.sendMessage(from, {
            document: video,
            mimetype: 'video/mp4',
            fileName: 'facebook-download.mp4',
            caption
          }, { quoted: msg });
        }
        return;
      }

      const targets = provider.endpoints || [{ url: provider.endpoint, params: () => ({ url }) }];
      let mediaUrl = null;
      let lastError = null;
      for (const target of targets) {
        try {
          const request = {
            timeout: 20000,
            params: target.params(url),
            headers: target.headers || { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' }
          };
          let response;
          if (target.method === 'post') {
            const { params, ...postConfig } = request;
            const body = new URLSearchParams(
              Object.entries(params || {}).map(([key, value]) => [key, String(value)])
            ).toString();
            response = await axios.post(target.url, body, {
              ...postConfig,
              headers: {
                ...(postConfig.headers || {}),
                'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8'
              }
            });
          } else {
            response = await axios.get(target.url, request);
          }
          mediaUrl = target.field ? target.field(response.data) : provider.field(response.data);
          if (mediaUrl && /^https:\/\//i.test(mediaUrl)) break;
          lastError = new Error('Provider returned no downloadable media.');
        } catch (error) {
          lastError = error;
        }
      }
      if (!mediaUrl || !/^https:\/\//i.test(mediaUrl)) {
        throw lastError || new Error('No downloadable media was returned.');
      }
      const response = await axios.get(mediaUrl, {
        timeout: 60000,
        responseType: 'arraybuffer',
        maxContentLength: 50 * 1024 * 1024,
        maxBodyLength: 50 * 1024 * 1024
      });

      const { buffer, mime: responseMime } = validateMediaResponse(response);
      const mime = responseMime || 'video/mp4';

      const caption = redDragon(`${provider.label.toUpperCase()} DOWNLOAD`, [
        'Download complete.',
        'File attached.'
      ], footer);
      if (mime.startsWith('video/')) {
        try {
          await socket.sendMessage(from, { video: buffer, mimetype: mime, caption }, { quoted: msg });
        } catch (videoError) {
          console.warn(`${provider.label} video upload failed; sending as document:`, videoError.message);
          await socket.sendMessage(from, { document: buffer, mimetype: mime, fileName: `${provider.label.toLowerCase()}-download.mp4`, caption }, { quoted: msg });
        }
      } else {
        await socket.sendMessage(from, { document: buffer, mimetype: mime || 'application/octet-stream', fileName: `${provider.label.toLowerCase()}-download.bin`, caption }, { quoted: msg });
      }
    } catch (error) {
      console.error(`${command} downloader error:`, error.message);
      await socket.sendMessage(from, { text: redDragon(`${provider.label} DOWNLOAD FAILED`, [error.message], footer) }, { quoted: msg });
    }
  }
};
