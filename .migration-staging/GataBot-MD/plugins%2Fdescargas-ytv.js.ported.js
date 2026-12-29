'use strict';

const { searchYouTube } = require('../../lib/youtube-search');
const { getDfsYouTubeVideo } = require('../../lib/dfs-youtube');
const { redDragon, cleanFileName } = require('../../lib/response-style');

const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const ORIGINAL_ALIASES = ['video', 'fgmp4', 'dlmp4', 'getvid', 'yt', 'ytv', 'ytmp4'];

function clean(value, fallback = 'YouTube video', max = 180) {
  return String(value || fallback).replace(/[\r\n]+/g, ' ').trim().slice(0, max);
}

function isYouTubeUrl(value) {
  return /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com|youtu\.be)\//i.test(String(value || '').trim());
}

async function resolveVideo(input) {
  const query = String(input || '').trim();
  if (!query) throw new Error('Enter a YouTube search phrase or paste a YouTube URL.');
  if (isYouTubeUrl(query)) return { url: query, title: 'YouTube video' };

  const result = await searchYouTube(query);
  const video = result.videos?.[0];
  if (!video?.url) throw new Error('No YouTube results were found. Try different search words.');
  return video;
}

module.exports = {
  // The source aliases are recorded above, but ytv3 avoids competing with the
  // target's existing ytv1 and ytv2 downloader commands.
  commands: ['ytv3'],
  async run(ctx) {
    const { socket, from, msg, args, prefix, footer } = ctx;
    const input = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim().slice(0, 500);
    const commandPrefix = prefix || '.';

    if (!input) {
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE VIDEO', [
          `Usage: ${commandPrefix}ytv3 <search words or YouTube URL>`,
          'A search phrase downloads the first matching result.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, { react: { text: '📥', key: msg.key } }).catch(() => {});
    try {
      const video = await resolveVideo(input);
      const result = await getDfsYouTubeVideo(video.url, '720');
      if (!Buffer.isBuffer(result.buffer) || !result.buffer.length) {
        throw new Error('The YouTube backend returned no video data.');
      }
      if (result.buffer.length > MAX_VIDEO_BYTES) {
        throw new Error('The video exceeds the 50 MB upload limit.');
      }

      const title = clean(result.title || video.title);
      const caption = redDragon('YOUTUBE VIDEO', [
        `Title: ${title}`,
        `Provider: ${clean(result.provider, 'Configured download service', 100)}`,
        'Download complete.'
      ], footer);
      try {
        await socket.sendMessage(from, {
          video: result.buffer,
          mimetype: 'video/mp4',
          caption
        }, { quoted: msg });
      } catch (sendError) {
        console.warn('[YTV3] Video upload failed; sending as a document:', sendError.message);
        await socket.sendMessage(from, {
          document: result.buffer,
          mimetype: 'video/mp4',
          fileName: cleanFileName(`${title}.mp4`, 'red-dragon-video.mp4'),
          caption
        }, { quoted: msg });
      }
    } catch (error) {
      console.error('[YTV3] Download failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE DOWNLOAD FAILED', [clean(error.message, 'Unable to download this video right now.', 300)], footer)
      }, { quoted: msg });
    }
  }
};
