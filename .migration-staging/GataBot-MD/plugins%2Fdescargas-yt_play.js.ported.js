'use strict';

const existingPlay = require('./play');
const existingDownloader = require('./download');
const { redDragon, cleanFileName } = require('../lib/response-style');

const MAX_QUERY_LENGTH = 300;
const YOUTUBE_URL = /^https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\//i;

function cleanText(value, maxLength = 180) {
  return String(value || '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function getArgs(args) {
  return Array.isArray(args) ? args.map(value => String(value)) : String(args || '').split(/\s+/);
}

async function resolveVideo(query) {
  const video = await existingPlay.resolveVideo(query);
  if (!video || !YOUTUBE_URL.test(String(video.url || ''))) {
    throw new Error('No valid YouTube video was found.');
  }
  return video;
}

module.exports = {
  // The target already assigns "play" to its existing music downloader.
  commands: ['play2'],

  async run(ctx) {
    const { socket, from, msg, prefix, footer } = ctx;
    const commandPrefix = prefix || '.';
    const parts = getArgs(ctx.args);
    const first = String(parts[0] || '').toLowerCase();
    const mode = first === 'audio' || first === 'video' ? first : '';
    const query = (mode ? parts.slice(1) : parts).join(' ').trim().slice(0, MAX_QUERY_LENGTH);

    if (!query) {
      const usage = mode
        ? `Usage: ${commandPrefix}play2 ${mode} <song name or YouTube URL>`
        : `Usage: ${commandPrefix}play2 <song name or YouTube URL>`;
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE PLAY', [
          usage,
          `Example: ${commandPrefix}play2 Billie Eilish - Bellyache`,
          `Choose a format: ${commandPrefix}play2 audio <query> or ${commandPrefix}play2 video <query>`
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      if (msg?.key) {
        await socket.sendMessage(from, { react: { text: mode === 'video' ? '📽️' : '🎵', key: msg.key } }).catch(() => {});
      }

      const video = await resolveVideo(query);
      const title = cleanText(video.title, 180) || 'YouTube video';
      const url = String(video.url);

      if (!mode) {
        await socket.sendMessage(from, {
          text: redDragon('YOUTUBE PLAY', [
            `Title: ${title}`,
            `Link: ${url}`,
            '',
            `Audio: ${commandPrefix}play2 audio ${query}`,
            `Video: ${commandPrefix}play2 video ${query}`
          ], footer)
        }, { quoted: msg });
        return;
      }

      if (mode === 'audio') {
        const result = await existingPlay.xliconSongDownload(url);
        const audio = await existingPlay.downloadAudio(result.download);
        const finalTitle = cleanText(result.title || title, 160) || 'Red Dragon audio';
        await socket.sendMessage(from, {
          document: audio,
          mimetype: 'audio/mpeg',
          fileName: cleanFileName(`${finalTitle}.mp3`, 'red-dragon-audio.mp3'),
          caption: redDragon('YOUTUBE AUDIO', [`Title: ${finalTitle}`, 'Format: MP3'], footer)
        }, { quoted: msg });
        return;
      }

      // Reuse the target's bounded universal downloader for the selected YouTube video.
      await existingDownloader.run({ ...ctx, args: [url] });
    } catch (error) {
      console.error('[PLAY2] YouTube request failed:', error?.message || error);
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE PLAY FAILED', [
          'The search or download could not be completed. Please try again later.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
