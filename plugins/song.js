'use strict';

const axios = require('axios');
const { redDragon, cleanFileName } = require('../lib/response-style');
const { searchYouTube } = require('../lib/youtube-search');
const { knightSongDownload } = require('../lib/api');

const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
const XLICON_AUDIO_API = 'https://api-abztech.apps.mistral.run/download/ytmp3';

function clean(value, fallback = 'Unknown') {
  return String(value ?? fallback).replace(/[\r\n]+/g, ' ').trim();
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
  if (!buffer.length) throw new Error('The music provider returned an empty audio file.');
  if (buffer.length > MAX_AUDIO_BYTES) throw new Error('Audio exceeds the 20 MB limit.');
  return buffer;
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
    headers: { Accept: 'application/json' }
  });

  if (status >= 400 || data?.status === false || data?.success === false) {
    throw new Error(data?.message || data?.error || data?.msg || \`XLICON API HTTP \${status}\`);
  }

  const result = data?.download || data?.result?.download || data?.result || data?.data || data;
  const download =
    result?.downloadUrl ||
    result?.download_url ||
    result?.url ||
    data?.downloadUrl ||
    data?.download_url;

  if (typeof download !== 'string' || !/^https?:\/\//i.test(download)) {
    throw new Error('XLICON API returned no valid MP3 download URL.');
  }

  return {
    download,
    title: result?.title || data?.title || data?.metadata?.title || null
  };
}

module.exports = {
  commands: ['play', 'song'],
  async run(ctx) {
    const { socket, from, msg, args, footer, command } = ctx;
    const query = args.join(' ').trim().slice(0, 300);
    const isPlay = String(command || '').toLowerCase() === 'play';

    if (!query) {
      await socket.sendMessage(from, {
        text: redDragon(isPlay ? 'PLAY' : 'SONG', [\`Usage: .\${command} <song name or YouTube URL>\`], footer)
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
        text: redDragon(isPlay ? 'PLAY' : 'SONG', [
          'Found the song.',
          isPlay ? 'Downloading with XLICON music API...' : 'Downloading with Knightbot music API...'
        ], footer)
      }, { quoted: msg });

      // .play uses XLICON. .song intentionally remains on Knightbot.
      const result = isPlay
        ? await xliconSongDownload(video.url)
        : await knightSongDownload(video.url);

      const audioBuffer = await downloadAudioBuffer(result.download);
      const title = clean(result.title || video.title, 'red-dragon-song');

      await socket.sendMessage(from, {
        document: audioBuffer,
        mimetype: 'audio/mpeg',
        fileName: cleanFileName(\`\${title}.mp3\`, 'red-dragon-song.mp3'),
        caption: redDragon('SONG DOWNLOAD', [
          \`Provider: \${isPlay ? 'XLICON' : 'Knightbot'} API\`,
          \`Title: \${title}\`,
          'Format: MP3'
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error(\`[\${isPlay ? 'play' : 'song'}] download failed:\`, error.message);
      await socket.sendMessage(from, {
        text: redDragon(isPlay ? 'PLAY ERROR' : 'SONG ERROR', [
          \`\${isPlay ? 'XLICON' : 'Knightbot'} music API could not complete this download.\`,
          clean(error.message, 'Please try again later.')
        ], footer)
      }, { quoted: msg });
    }
  }
};
