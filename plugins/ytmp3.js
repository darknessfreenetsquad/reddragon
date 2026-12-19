'use strict';

const yts = require('yt-search');
const { redDragon, cleanFileName } = require('../lib/response-style');

const YOUTUBE_URL = /^https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\//i;
const API_BASE = 'https://api-abztech.apps.mistral.run/download/ytmp3';

module.exports = {
  commands: ['ytmp3'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const input = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();

    if (!input) {
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE AUDIO', [
          'Usage: .ytmp3 <YouTube link>',
          'Usage: .ytmp3 <search query>'
        ], footer)
      }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, { react: { text: '🎵', key: msg.key } });

    try {
      let finalUrl = input;
      let searchInfo = null;

      if (!YOUTUBE_URL.test(input)) {
        const results = await yts(input);
        if (!results?.videos?.length) {
          await socket.sendMessage(from, {
            text: redDragon('YOUTUBE AUDIO', ['No results found on YouTube.'], footer)
          }, { quoted: msg });
          return;
        }
        searchInfo = results.videos[0];
        finalUrl = searchInfo.url;
      }

      const apiUrl = `${API_BASE}?url=${encodeURIComponent(finalUrl)}`;
      const apiRes = await fetch(apiUrl);
      let data;
      try {
        data = await apiRes.json();
      } catch {
        throw new Error(`Audio API returned invalid JSON (HTTP ${apiRes.status}).`);
      }

      if (!apiRes.ok || !data?.status || !data?.download?.downloadUrl) {
        throw new Error(data?.message || 'Failed to get audio URL from provider.');
      }

      const title = String(data.download.title || searchInfo?.title || 'YouTube Audio');
      const audioRes = await fetch(data.download.downloadUrl);
      if (!audioRes.ok) throw new Error(`Audio download failed: HTTP ${audioRes.status}`);

      const buffer = Buffer.from(await audioRes.arrayBuffer());
      if (!buffer.length) throw new Error('Downloaded audio is empty.');

      const fileName = cleanFileName(title + '.mp3', 'red-dragon-audio.mp3');
      await socket.sendMessage(from, {
        audio: buffer,
        mimetype: 'audio/mpeg',
        fileName,
        ptt: false
      }, { quoted: msg });
    } catch (error) {
      console.error('[YTMP3] Error:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('YOUTUBE AUDIO FAILED', [error.message || 'Unknown error.'], footer)
      }, { quoted: msg });
    }
  }
};
