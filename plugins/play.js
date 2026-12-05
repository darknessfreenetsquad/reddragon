'use strict';

const axios = require('axios');
const { redDragon, cleanFileName } = require('../lib/response-style');
const { searchYouTube } = require('../lib/youtube-search');

const XLICON_AUDIO_API = 'https://api-abztech.apps.mistral.run/download/ytmp3';
const MAX_AUDIO_BYTES = 20 * 1024 * 1024;

function clean(value, fallback = 'Unknown') {
  return String(value ?? fallback).replace(/[\r\n]+/g, ' ').trim().slice(0, 180);
}

async function findSong(query) {
  const direct = String(query || '').trim();
  if (/^https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\//i.test(direct)) {
    return { videos: [{ url: direct, title: 'YouTube audio' }] };
  }
  return searchYouTube(direct);
}

async function xliconSongDownload(url) {
  const { data, status } = await axios.get(XLICON_AUDIO_API, {
    params: { url },
    timeout: 120000,
    validateStatus: () => true,
    headers: { Accept: 'application/json', 'User-Agent': 'RedDragon-WhatsApp-Bot/1.0' }
  });
  if (status >= 400 || data?.status === false || data?.success === false) {
    throw new Error(data?.message || data?.error || data?.msg || `XLICON API HTTP ${status}`);
  }
  const result = data?.download || data?.result?.download || data?.result || data?.data || data;
  const download = result?.downloadUrl || result?.download_url || result?.url ||
    data?.downloadUrl || data?.download_url;
  if (typeof download !== 'string' || !/^https?:\/\//i.test(download)) {
    throw new Error('XLICON API returned no valid MP3 download URL.');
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
    throw new Error('The provider returned an error response instead of MP3 audio.');
  }
  return buffer;
}

module.exports = {
  commands: ['play'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const query = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim().slice(0, 300);
    if (!query) {
      await socket.sendMessage(from, { text: redDragon('PLAY', ['Usage: .play <song name or YouTube URL>'], footer) }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, { react: { text: '🎵', key: msg.key } }).catch(() => {});
    try {
      const search = await findSong(query);
      const video = Array.isArray(search?.videos) ? search.videos[0] : null;
      if (!video?.url) throw new Error('No song was found. Try another title or paste a YouTube URL.');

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
