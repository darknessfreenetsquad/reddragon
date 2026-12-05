'use strict';

const axios = require('axios');
const { redDragon, cleanFileName } = require('../lib/response-style');

const XLICON_BASE = 'https://api-abztech.apps.mistral.run';
const MAX_AUDIO_BYTES = 20 * 1024 * 1024;

function clean(value, fallback = 'Unknown') {
  return String(value ?? fallback).replace(/[\r\n]+/g, ' ').trim().slice(0, 180);
}

function youtubeId(url) {
  return String(url || '').match(/(?:youtube\.com\/(?:watch\?.*?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i)?.[1] || null;
}

function validYouTubeUrl(value) {
  return /^https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\//i.test(String(value || '').trim());
}

function normalizeSearchResults(data) {
  const results = data?.data?.results || data?.results || data?.data?.videos || [];
  if (!Array.isArray(results)) return [];
  return results.filter(item => validYouTubeUrl(item?.url)).map(item => ({
    url: item.url,
    videoId: item.videoId || youtubeId(item.url),
    title: item.title || 'YouTube audio',
    thumbnail: item.thumbnails?.find(image => image?.width === 320)?.url || item.thumbnails?.[0]?.url || null
  }));
}

async function searchXlicon(query) {
  const { data, status } = await axios.get(`${XLICON_BASE}/search/yts2`, {
    params: { search: query },
    timeout: 25000,
    validateStatus: () => true,
    headers: { Accept: 'application/json', 'User-Agent': 'RedDragon-WhatsApp-Bot/1.0' }
  });
  if (status >= 400 || data?.status === false || data?.success === false) {
    throw new Error(data?.message || data?.error || `XLICON YouTube search HTTP ${status}`);
  }
  return normalizeSearchResults(data);
}

async function resolveVideo(input) {
  const query = String(input || '').trim();
  if (validYouTubeUrl(query)) {
    const id = youtubeId(query);
    if (id) {
      try {
        const results = await searchXlicon(id);
        const exact = results.find(item => item.videoId === id);
        if (exact) return exact;
      } catch (error) {
        console.warn('[PLAY] XLICON metadata lookup failed; using supplied URL:', error.message);
      }
    }
    return { url: query, videoId: id, title: 'YouTube audio' };
  }

  const results = await searchXlicon(query);
  if (!results.length) throw new Error('XLICON YouTube search returned no usable results.');
  return results[0];
}

async function xliconSongDownload(url) {
  const { data, status } = await axios.get(`${XLICON_BASE}/download/ytmp3`, {
    params: { url },
    timeout: 120000,
    validateStatus: () => true,
    headers: { Accept: 'application/json', 'User-Agent': 'RedDragon-WhatsApp-Bot/1.0' }
  });
  if (status >= 400 || data?.status === false || data?.success === false) {
    throw new Error(data?.message || data?.error || data?.msg || `XLICON MP3 API HTTP ${status}`);
  }

  const result = data?.download || data?.result?.download || data?.result || data?.data || data;
  const download = result?.downloadUrl || result?.download_url || result?.url ||
    data?.downloadUrl || data?.download_url;
  if (typeof download !== 'string' || !/^https?:\/\//i.test(download)) {
    throw new Error('XLICON MP3 API returned no valid download URL.');
  }
  return { download, title: result?.title || data?.title || data?.metadata?.title || null };
}

async function downloadAudio(url) {
  const response = await axios.get(url, {
    timeout: 60000,
    responseType: 'arraybuffer',
    maxContentLength: MAX_AUDIO_BYTES,
    maxBodyLength: MAX_AUDIO_BYTES,
    validateStatus: status => status >= 200 && status < 300,
    headers: { 'User-Agent': 'Mozilla/5.0 RedDragonBot/1.0' }
  });
  const buffer = Buffer.from(response.data || []);
  const mime = String(response.headers?.['content-type'] || '').toLowerCase();
  if (!buffer.length) throw new Error('The music provider returned an empty audio file.');
  if (buffer.length > MAX_AUDIO_BYTES) throw new Error('Audio exceeds the 20 MB limit.');
  if (mime.includes('text/html') || mime.includes('application/json')) {
    throw new Error('XLICON returned an error response instead of MP3 audio.');
  }
  return buffer;
}

module.exports = {
  commands: ['play'],
  searchXlicon,
  resolveVideo,
  xliconSongDownload,
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const query = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim().slice(0, 300);
    if (!query) {
      await socket.sendMessage(from, { text: redDragon('PLAY', ['Usage: .play <song name or YouTube URL>', 'Search and MP3 download are powered by XLICON.'], footer) }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, { react: { text: '🎵', key: msg.key } }).catch(() => {});
    try {
      const video = await resolveVideo(query);
      const result = await xliconSongDownload(video.url);
      const audio = await downloadAudio(result.download);
      const title = clean(result.title || video.title, 'RedDragon song');
      await socket.sendMessage(from, {
        document: audio,
        mimetype: 'audio/mpeg',
        fileName: cleanFileName(`${title}.mp3`, 'red-dragon-song.mp3'),
        caption: redDragon('PLAY DOWNLOAD', ['Provider: XLICON API', `Title: ${title}`, 'Format: MP3'], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[PLAY] XLICON download failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('PLAY ERROR', [clean(error.message, 'Unable to download this song right now.')], footer)
      }, { quoted: msg });
    }
  }
};
