'use strict';

const yts = require('yt-search');
const { redDragon } = require('../lib/response-style');

let lastQuality = 720;
const MAX_SIZE = 64 * 1024 * 1024;
const YOUTUBE_URL = /^https?:\/\/(?:www\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/|live\/)|youtu\.be\/)/i;

module.exports = {
  commands: ['ymp4', 'ytmp4', 'ytvideo', 'ytdl', 'ytv1'],
  async run(ctx) {
    const { socket, from, msg, args } = ctx;
    const input = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();

    if (!input) {
      return socket.sendMessage(from, {
        text: redDragon('YOUTUBE MP4', ['Usage: .ymp4 <YouTube link or search query>'])
      }, { quoted: msg });
    }

    try {
      await socket.sendMessage(from, { react: { text: '🎬', key: msg.key } });

      let finalUrl = input;
      let searchInfo = null;

      if (!YOUTUBE_URL.test(input)) {
        const results = await yts(input);
        if (!results?.videos?.length) {
          return socket.sendMessage(from, {
            text: redDragon('YOUTUBE MP4', ['❌ No YouTube results found.'])
          }, { quoted: msg });
        }
        searchInfo = results.videos[0];
        finalUrl = searchInfo.url;
      }

      const apiUrl = 'https://api-abztech.apps.mistral.run/download/ytdl?url=' + encodeURIComponent(finalUrl);
      const apiRes = await fetch(apiUrl);
      let data;
      try { data = await apiRes.json(); } catch { data = {}; }

      if (!apiRes.ok || !data?.status) {
        throw new Error(data?.message || 'Failed to get video from provider.');
      }

      const title = data.title || searchInfo?.title || 'YouTube Video';
      const duration = data.duration || 'Unknown';
      const videos = [...(Array.isArray(data.video) ? data.video : [])];

      if (data.downloadUrl) {
        videos.push({ quality: data.quality || '720p', url: data.downloadUrl });
      }

      const uniqueVideos = [...new Map(videos.filter(v => v?.url).map(v => [v.url, v])).values()];
      if (!uniqueVideos.length) throw new Error('No MP4 format found.');

      lastQuality = lastQuality === 480 ? 720 : 480;
      const selected = uniqueVideos.find(v => Number(v.quality?.match(/\d+/)?.[0]) === lastQuality)
        || uniqueVideos.find(v => Number(v.quality?.match(/\d+/)?.[0]) === 720)
        || uniqueVideos[0];
      const quality = selected.quality || 'Unknown';

      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE MP4', [
          '⏳ Downloading video...',
          '',
          '🎬 ' + title,
          '📺 Quality: ' + quality,
          '⏱️ Duration: ' + duration
        ])
      }, { quoted: msg });

      const videoRes = await fetch(selected.url);
      if (!videoRes.ok) throw new Error('Download failed: HTTP ' + videoRes.status);

      const contentLength = Number(videoRes.headers.get('content-length'));
      if (Number.isFinite(contentLength) && contentLength > MAX_SIZE) {
        await videoRes.body?.cancel();
        throw new Error('Video exceeds 64 MB. Download cancelled.');
      }

      const chunks = [];
      let totalSize = 0;
      if (!videoRes.body) throw new Error('Video response has no readable body.');

      for await (const chunk of videoRes.body) {
        totalSize += chunk.length;
        if (totalSize > MAX_SIZE) {
          await videoRes.body.cancel();
          throw new Error('Video exceeds 64 MB. Download cancelled.');
        }
        chunks.push(chunk);
      }

      const buffer = Buffer.concat(chunks);
      if (!buffer.length) throw new Error('Downloaded video is empty.');

      const safeName = title.replace(/[\\/:*?"<>|]/g, '').trim().slice(0, 100) || 'video';
      await socket.sendMessage(from, {
        video: buffer,
        mimetype: 'video/mp4',
        fileName: safeName + '.mp4',
        caption: redDragon('YOUTUBE MP4', [
          '🎬 ' + title,
          '',
          '📺 Quality: ' + quality,
          '⏱️ Duration: ' + duration,
          '📦 Size: ' + (buffer.length / (1024 * 1024)).toFixed(2) + ' MB'
        ]),
        contextInfo: {
          forwardingScore: 999,
          isForwarded: true
        }
      }, { quoted: msg });

      await socket.sendMessage(from, { react: { text: '✅', key: msg.key } });
    } catch (err) {
      console.error('YMP4 error:', err);
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE MP4 ERROR', ['❌ Download failed.', '', err.message || 'Unknown error'])
      }, { quoted: msg });
    }
  }
};
