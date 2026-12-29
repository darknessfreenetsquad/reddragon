'use strict';

const existingPlay = require('./play');
const { getDfsYouTubeVideo } = require('../lib/dfs-youtube');
const { redDragon, cleanFileName } = require('../lib/response-style');

const MAX_QUERY_LENGTH = 300;
const YOUTUBE_URL = /^https:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\//i;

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

async function resolveYouTubeTarget(query) {
  const video = await existingPlay.resolveVideo(query);
  const url = String(video?.url || '').trim();
  if (!YOUTUBE_URL.test(url)) throw new Error('No valid HTTPS YouTube video was found.');
  return { ...video, url };
}

module.exports = {
  // The source aliases overlap the existing YouTube play family; expose one distinct numbered alias.
  commands: ['playdoc4'],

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
        text: redDragon('YOUTUBE DOCUMENT', [
          `Usage: ${commandPrefix}playdoc4 <audio|video> <search words or HTTPS YouTube URL>`,
          `Example: ${commandPrefix}playdoc4 audio Billie Eilish`,
          `Video: ${commandPrefix}playdoc4 video https://youtu.be/PtFMh6Tccag`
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

      const video = await resolveYouTubeTarget(query);
      const title = cleanText(video.title, 180) || 'YouTube media';

      if (mode === 'audio') {
        const result = await existingPlay.xliconSongDownload(video.url);
        const audio = await existingPlay.downloadAudio(result.download);
        const finalTitle = cleanText(result.title || title, 160) || 'Red Dragon audio';
        await socket.sendMessage(from, {
          document: audio,
          mimetype: 'audio/mpeg',
          fileName: cleanFileName(`${finalTitle}.mp3`, 'red-dragon-audio.mp3'),
          caption: redDragon('YOUTUBE AUDIO DOCUMENT', [
            `Title: ${finalTitle}`,
            'Format: MP3'
          ], footer)
        }, { quoted: msg });
        return;
      }

      const result = await getDfsYouTubeVideo(video.url, '720');
      const finalTitle = cleanText(result.title || title, 180) || 'YouTube video';
      await socket.sendMessage(from, {
        document: result.buffer,
        mimetype: 'video/mp4',
        fileName: cleanFileName(`${finalTitle}.mp4`, 'red-dragon-video.mp4'),
        caption: redDragon('YOUTUBE VIDEO DOCUMENT', [
          `Title: ${finalTitle}`,
          `Provider: ${result.provider}`,
          'Download complete.'
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[PLAYDOC4] YouTube document request failed:', error?.message || error);
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE DOCUMENT FAILED', [
          'The search or download could not be completed. Please check the URL and try again later.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
