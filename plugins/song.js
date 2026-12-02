'use strict';

const axios = require('axios');
const { redDragon, cleanFileName } = require('../lib/response-style');
const { searchYouTube } = require('../lib/youtube-search');
const { knightSongDownload } = require('../lib/api');

const MAX_AUDIO_BYTES = 20 * 1024 * 1024;

function clean(value, fallback = 'Unknown') {
  return String(value ?? fallback).replace(/[\\r\\n]+/g, ' ').trim();
}

async function downloadAudioBuffer(url) {
  const response = await axios.get(url, {
    timeout: 60000,
    responseType: 'arraybuffer',
    maxContentLength: MAX_AUDIO_BYTES,
    maxBodyLength: MAX_AUDIO_BYTES,
    validateStatus: status => status >= 200 && status < 300
  });
  const buffer = Buffer.from(response.data);
  if (!buffer.length) throw new Error('Knightbot returned an empty audio file.');
  if (buffer.length > MAX_AUDIO_BYTES) throw new Error('Audio exceeds the 20 MB limit.');
  return buffer;
}

async function findSong(query) {
  const direct = String(query || '').trim();
  if (/^https?:\\/\\/(?:www\\.)?(?:youtube\\.com|youtu\\.be)\\//i.test(direct)) {
    return { videos: [{ url: direct, title: 'YouTube audio' }] };
  }
  return searchYouTube(direct);
}

module.exports = {
  commands: ['play', 'song'],
  async run(ctx) {
    const { socket, from, msg, args, footer, command } = ctx;
    const query = args.join(' ').trim().slice(0, 300);
    if (!query) {
      await socket.sendMessage(from, {
        text: redDragon('SONG', [`Usage: .${command} <song name or YouTube URL>`], footer)
      }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, { react: { text: '🎵', key: msg.key } });
    try {
      const search = await findSong(query);
      const video = Array.isArray(search?.videos) ? search.videos[0] : null;
      if (!video?.url) {
        await socket.sendMessage(from, {
          text: redDragon('SONG SEARCH', ['No song was found. Try another title or paste a YouTube URL.'], footer)
        }, { quoted: msg });
        return;
      }

      await socket.sendMessage(from, {
        text: redDragon('SONG', ['Found the song. Downloading with Knightbot API only...'], footer)
      }, { quoted: msg });

      // Knightbot is the only audio-download provider. No backup APIs are called.
      const result = await knightSongDownload(video.url);
      if (!/^https?:\\/\\//i.test(result?.download || '')) {
        throw new Error('Knightbot API returned no audio download link.');
      }

      const audioBuffer = await downloadAudioBuffer(result.download);
      const title = clean(result.title || video.title, 'red-dragon-song');
      await socket.sendMessage(from, {
        document: audioBuffer,
        mimetype: 'audio/mpeg',
        fileName: cleanFileName(`${title}.mp3`, 'red-dragon-song.mp3'),
        caption: redDragon('SONG DOWNLOAD', [
          'Provider: Knightbot API',
          `Title: ${title}`,
          'Format: MP3'
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[song] Knightbot download failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('SONG ERROR', [
          'Knightbot API could not complete this download.',
          clean(error.message, 'Please try again later.')
        ], footer)
      }, { quoted: msg });
    }
  }
};
