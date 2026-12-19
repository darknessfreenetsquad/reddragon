'use strict';

const axios = require('axios');
const settings = require('../settings');

const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const INFO_TIMEOUT = 60000;
const DOWNLOAD_TIMEOUT = 15 * 60 * 1000;

function endpoint() {
  const base = String(settings.dfsApiUrl || '').trim();
  if (!base) throw new Error('DFS YouTube backend is not configured. Set DFS_API_URL to your backend IP/domain and port in the panel.');
  let url;
  try { url = new URL('/api/v1/youtube', base); }
  catch (_) { throw new Error('DFS_API_URL is invalid. Use http://YOUR_BACKEND_IP:PORT or https://your-api-domain.'); }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('DFS_API_URL must use HTTP or HTTPS.');
  return url.toString();
}

function headers() {
  const result = { Accept: 'application/json, video/mp4, */*', 'User-Agent': 'RedDragonBot/1.0' };
  if (settings.dfsApiKey) result.Authorization = 'Bearer ' + settings.dfsApiKey;
  return result;
}

function clean(value) {
  return String(value || '').replace(/[\\r\\n]+/g, ' ').trim().slice(0, 180);
}

async function getDfsYouTubeVideo(inputUrl, quality = '720') {
  const url = String(inputUrl || '').trim();
  if (!/^https:\/\/(?:www\\.|m\\.)?(?:youtube\\.com|youtu\\.be)\//i.test(url)) {
    throw new Error('Provide a valid HTTPS YouTube URL.');
  }
  const base = endpoint();
  const authHeaders = headers();
  const info = await axios.get(base, {
    params: { url, action: 'info' },
    timeout: INFO_TIMEOUT,
    headers: authHeaders,
    validateStatus: () => true
  });
  if (info.status >= 400 || !info.data?.success) {
    throw new Error(info.data?.error || 'DFS YouTube info request failed (HTTP ' + info.status + ').');
  }

  const media = await axios.get(base, {
    params: { url, action: 'download', type: 'video', quality: String(quality || '720').replace(/p$/i, '') },
    timeout: DOWNLOAD_TIMEOUT,
    responseType: 'arraybuffer',
    maxContentLength: MAX_VIDEO_BYTES,
    maxBodyLength: MAX_VIDEO_BYTES,
    headers: { ...authHeaders, Accept: 'video/mp4, application/octet-stream, application/json' },
    validateStatus: () => true
  });
  const mime = String(media.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (media.status >= 400 || mime.includes('application/json') || mime.includes('text/html')) {
    let detail = '';
    try {
      const parsed = JSON.parse(Buffer.from(media.data || []).toString('utf8'));
      detail = parsed.error || parsed.message || '';
    } catch (_) {}
    throw new Error(detail || 'DFS YouTube download failed (HTTP ' + media.status + '). Check yt-dlp and FFmpeg on the backend.');
  }
  const buffer = Buffer.from(media.data || []);
  if (!buffer.length) throw new Error('DFS YouTube returned an empty video.');
  if (buffer.length > MAX_VIDEO_BYTES) throw new Error('Video exceeds the 50 MB WhatsApp upload limit.');
  if (!mime.startsWith('video/')) throw new Error('DFS YouTube returned unexpected media type: ' + (mime || 'unknown'));
  const disposition = String(media.headers?.['content-disposition'] || '');
  const filename = disposition.match(/filename="?([^";]+)"?/i)?.[1] || '';
  return {
    buffer,
    title: clean(info.data.video?.title) || clean(filename.replace(/\\.[^.]+$/, '')) || 'YouTube video',
    provider: 'DFS SourceAPI (yt-dlp)'
  };
}

module.exports = { getDfsYouTubeVideo };
