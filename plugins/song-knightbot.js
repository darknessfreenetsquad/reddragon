'use strict';

const axios = require('axios');
const { redDragon, cleanFileName } = require('../lib/response-style');
const { searchYouTube } = require('../lib/youtube-search');
const { knightSongDownload } = require('../lib/api');

const MAX_AUDIO_BYTES = 20 * 1024 * 1024;

async function downloadKnightAudio(url) {
  const response = await axios.get(url, {
    timeout: 60000,
    responseType: 'arraybuffer',
    maxContentLength: MAX_AUDIO_BYTES,
    maxBodyLength: MAX_AUDIO_BYTES,
    validateStatus: status => status >= 200 && status < 300
  });
  const buffer = Buffer.from(response.data || []);
  const mime = String(response.headers?.['content-type'] || '').toLowerCase();
  if (!buffer.length) throw new Error('Knightbot returned an empty audio file.');
  if (buffer.length > MAX_AUDIO_BYTES) throw new Error('Audio exceeds the 20 MB limit.');
  if (mime.includes('text/html') || mime.includes('application/json')) {
    throw new Error('Knightbot returned an error response instead of audio.');
  }
  return buffer;
}

module.exports = {
  commands: ['song'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const query = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim().slice(0, 300);
    if (!query) {
      await socket.sendMessage(from, { text: redDragon('SONG', ['Usage: .song <song name or YouTube URL>', 'Provider: Knightbot API'], footer) }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, { react: { text: '🎵', key: msg.key } }).catch(() => {});
    try {
      const direct = /^https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\//i.test(query);
      const search = direct ? { videos: [{ url: query, title: 'YouTube audio' }] } : await searchYouTube(query);
      const video = Array.isArray(search?.videos) ? search.videos[0] : null;
      if (!video?.url) throw new Error('No song was found. Try another title or paste a YouTube URL.');

      const result = await knightSongDownload(video.url);
      const audio = await downloadKnightAudio(result.download);
      const title = String(result.title || video.title || 'RedDragon song').replace(/[\r\n]+/g, ' ').slice(0, 160);
      await socket.sendMessage(from, {
        document: audio,
        mimetype: 'audio/mpeg',
        fileName: cleanFileName(`${title}.mp3`, 'red-dragon-song.mp3'),
        caption: redDragon('SONG DOWNLOAD', ['Provider: Knightbot API', `Title: ${title}`, 'Format: MP3'], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[SONG] Knightbot download failed:', error.message);
      await socket.sendMessage(from, { text: redDragon('SONG ERROR', [error.message || 'Knightbot could not download this song.'], footer) }, { quoted: msg });
    }
  }
};
