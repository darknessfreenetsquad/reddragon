'use strict';

const existingPlay = require('./play');
const { getDfsYouTubeVideo } = require('../lib/dfs-youtube');
const { redDragon, cleanFileName } = require('../lib/response-style');

const MAX_QUERY_LENGTH = 300;
const YOUTUBE_URL = /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com|youtu\.be)\//i;
const HTTPS_YOUTUBE_URL = /^https:\/\/(?:www\.|m\.)?(?:youtube\.com|youtu\.be)\//i;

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
  const url = String(video?.url || '').trim();
  if (!YOUTUBE_URL.test(url)) throw new Error('No valid YouTube video was found.');
  return { ...video, url };
}

module.exports = {
  // Source commands play.1/play.2 overlap existing target features; use play3 to avoid collisions.
  commands: ['play3'],

  async run(ctx) {
    const { socket, from, msg, prefix, footer } = ctx;
    const commandPrefix = prefix || '.';
    const parts = getArgs(ctx.args);
    const first = String(parts[0] || '').toLowerCase();
    const mode = first === 'audio' || first === 'video' ? first : 'audio';
    const query = (first === 'audio' || first === 'video' ? parts.slice(1) : parts)
      .join(' ')
      .trim()
      .slice(0, MAX_QUERY_LENGTH);

    if (!query) {
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE PLAY', [
          `Usage: ${commandPrefix}play3 <song name or YouTube URL>`,
          `For video: ${commandPrefix}play3 video <song name or YouTube URL>`,
          `For audio: ${commandPrefix}play3 audio <song name or YouTube URL>`
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      if (msg?.key) {
        await socket.sendMessage(from, {
          react: { text: mode === 'video' ? '📽️' : '🎵', key: msg.key }
        }).catch(() => {});
      }

      const video = await resolveVideo(query);
      const title = cleanText(video.title, 180) || 'YouTube media';

      if (mode === 'audio') {
        const result = await existingPlay.xliconSongDownload(video.url);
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

      if (!HTTPS_YOUTUBE_URL.test(video.url)) {
        throw new Error('Video downloads require a secure HTTPS YouTube URL.');
      }
      const result = await getDfsYouTubeVideo(video.url, '720');
      const finalTitle = cleanText(result.title || title, 180) || 'YouTube video';
      const caption = redDragon('YOUTUBE VIDEO', [
        `Title: ${finalTitle}`,
        `Provider: ${result.provider}`,
        'Download complete.'
      ], footer);

      try {
        await socket.sendMessage(from, {
          video: result.buffer,
          mimetype: 'video/mp4',
          caption
        }, { quoted: msg });
      } catch (sendError) {
        console.warn('[PLAY3] Video message failed; sending as a document:', sendError.message);
        await socket.sendMessage(from, {
          document: result.buffer,
          mimetype: 'video/mp4',
          fileName: cleanFileName(`${finalTitle}.mp4`, 'red-dragon-video.mp4'),
          caption
        }, { quoted: msg });
      }
    } catch (error) {
      console.error('[PLAY3] YouTube request failed:', error?.message || error);
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE PLAY FAILED', [
          'The search or download could not be completed. Please try again later.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
