'use strict';

const path = require('path');

// Resolve project modules both from this migration staging folder and after
// the file is moved into the active plugins directory.
const projectRoot = path.resolve(__dirname, __dirname.includes('.migration-staging') ? '../..' : '..');
const { redDragon, cleanFileName } = require(path.join(projectRoot, 'lib', 'response-style'));
const { resolveVideo, xliconSongDownload, downloadAudio } = require(path.join(projectRoot, 'plugins', 'play'));

function cleanText(value, fallback = 'Unknown') {
  return String(value || fallback).replace(/[\r\n]+/g, ' ').trim().slice(0, 180);
}

module.exports = {
  // Numbered aliases keep this downloader distinct from the existing play/music family.
  commands: ['yta3', 'ytmp33'],

  async run(ctx) {
    const { socket, from, msg, args, prefix = '.', footer = '' } = ctx;
    const query = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim().slice(0, 300);

    if (!query) {
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE AUDIO', [
          `Usage: ${prefix}yta3 <song name or YouTube URL>`,
          'Downloads one MP3 audio track from a YouTube URL or search.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, { react: { text: '🎵', key: msg.key } }).catch(() => {});

    try {
      const video = await resolveVideo(query);
      const result = await xliconSongDownload(video.url);
      const audio = await downloadAudio(result.download);
      const title = cleanText(result.title || video.title, 'YouTube audio');
      const fileName = cleanFileName(`${title}.mp3`, 'red-dragon-audio.mp3');

      await socket.sendMessage(from, {
        audio,
        mimetype: 'audio/mpeg',
        ptt: false,
        fileName,
        caption: redDragon('YOUTUBE AUDIO', [
          `Title: ${title}`,
          'Format: MP3',
          'Maximum download size: 20 MB'
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[YTA3] YouTube audio download failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE AUDIO ERROR', [
          cleanText(error.message, 'Unable to download this audio right now.'),
          `Try again with ${prefix}play <song name or YouTube URL>.`
        ], footer)
      }, { quoted: msg });
    }
  }
};
