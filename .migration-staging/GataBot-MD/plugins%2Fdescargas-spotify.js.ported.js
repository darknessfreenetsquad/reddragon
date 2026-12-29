'use strict';

const axios = require('axios');
const net = require('net');
const path = require('path');
const projectRoot = __dirname.includes(`${path.sep}.migration-staging${path.sep}`)
  ? path.resolve(__dirname, '../..')
  : path.resolve(__dirname, '..');
const { redDragon, cleanFileName } = require(path.join(projectRoot, 'lib/response-style'));

const SEARCH_API = 'https://delirius-apiofc.vercel.app/search/spotify';
const DOWNLOAD_API = 'https://delirius-apiofc.vercel.app/download/spotifydl';
const MAX_AUDIO_BYTES = 15 * 1024 * 1024;
const MAX_QUERY_LENGTH = 300;

function cleanText(value, fallback = 'Unknown', limit = 180) {
  return String(value ?? fallback).replace(/[\r\n]+/g, ' ').trim().slice(0, limit) || fallback;
}

function spotifyUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    if (url.protocol !== 'https:' || url.hostname.toLowerCase() !== 'open.spotify.com') return null;
    if (!/^\/(?:track|album|playlist|episode)\/[A-Za-z0-9]+\/?$/i.test(url.pathname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function isPrivateAddress(hostname) {
  const host = String(hostname || '').replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return true;
  const version = net.isIP(host);
  if (version === 4) {
    const octets = host.split('.').map(Number);
    return octets[0] === 0 || octets[0] === 10 || octets[0] === 127 ||
      (octets[0] === 169 && octets[1] === 254) ||
      (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
      (octets[0] === 192 && octets[1] === 168) || octets[0] >= 224;
  }
  if (version === 6) return host === '::' || host === '::1' || /^f[cd]/i.test(host) || /^fe[89ab]/i.test(host);
  return false;
}

function safeDownloadUrl(value) {
  try {
    const url = new URL(String(value || ''));
    if (url.protocol !== 'https:' || !url.hostname || isPrivateAddress(url.hostname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function formatDuration(value, fallback = 'Unknown') {
  if (typeof value === 'string' && /^\d{1,3}:\d{2}$/.test(value.trim())) return value.trim();
  const durationMs = Number(value);
  if (!Number.isFinite(durationMs) || durationMs <= 0) return fallback;
  const totalSeconds = Math.floor(durationMs / 1000);
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`;
}

async function fetchAudio(downloadUrl) {
  const url = safeDownloadUrl(downloadUrl);
  if (!url) throw new Error('The music provider returned an unsafe download link.');

  const response = await axios.get(url, {
    timeout: 45000,
    responseType: 'arraybuffer',
    maxContentLength: MAX_AUDIO_BYTES,
    maxBodyLength: MAX_AUDIO_BYTES,
    maxRedirects: 0,
    validateStatus: status => status >= 200 && status < 300,
    headers: { Accept: 'audio/mpeg, audio/*;q=0.9, application/octet-stream;q=0.8' }
  });
  const audio = Buffer.from(response.data || []);
  const mime = String(response.headers?.['content-type'] || '').toLowerCase();
  if (!audio.length) throw new Error('The music provider returned an empty audio file.');
  if (audio.length > MAX_AUDIO_BYTES) throw new Error('The audio file exceeds the 15 MB limit.');
  if (mime.includes('text/html') || mime.includes('application/json')) {
    throw new Error('The provider returned an error page instead of audio.');
  }
  return audio;
}

module.exports = {
  // The source aliases `spotify` and `music` are already registered by plugins/music.js.
  commands: ['spotify2'],
  async run(ctx) {
    const { socket, from, msg, args, prefix, footer } = ctx;
    const query = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim().slice(0, MAX_QUERY_LENGTH);

    if (!query) {
      await socket.sendMessage(from, {
        text: redDragon('SPOTIFY DOWNLOAD', [
          `Usage: ${prefix || '.'}spotify2 <song title or Spotify URL>`,
          'Example: .spotify2 TWICE TT',
          'This command searches Spotify or accepts a Spotify track, album, playlist, or episode URL.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, { react: { text: '⌛', key: msg.key } }).catch(() => {});

    try {
      let selected = null;
      let trackUrl = spotifyUrl(query);

      if (!trackUrl) {
        const { data: search } = await axios.get(SEARCH_API, {
          params: { q: query },
          timeout: 25000,
          headers: { Accept: 'application/json' }
        });
        if (!search?.status || !Array.isArray(search?.data) || search.data.length === 0) {
          throw new Error('No results were found for that search.');
        }
        selected = search.data[0];
        trackUrl = spotifyUrl(selected?.url);
        if (!trackUrl) throw new Error('The search service returned an invalid Spotify link.');
      }

      const { data: downloadResult } = await axios.get(DOWNLOAD_API, {
        params: { url: trackUrl },
        timeout: 25000,
        headers: { Accept: 'application/json' }
      });
      if (!downloadResult?.status || !downloadResult?.data?.url) {
        throw new Error('The provider could not prepare an audio download.');
      }

      const details = downloadResult.data;
      const title = cleanText(details.title || selected?.title, 'Spotify track');
      const artist = cleanText(details.author || selected?.artist, 'Unknown artist');
      const duration = formatDuration(details.duration, selected?.duration ? cleanText(selected.duration, 'Unknown') : 'Unknown');
      const audio = await fetchAudio(details.url);

      await socket.sendMessage(from, {
        text: redDragon('SPOTIFY TRACK', [
          `Title: ${title}`,
          `Artist: ${artist}`,
          `Length: ${duration}`,
          `Spotify: ${trackUrl}`
        ], footer)
      }, { quoted: msg });

      await socket.sendMessage(from, {
        audio,
        fileName: cleanFileName(`${title}.mp3`, 'red-dragon-spotify.mp3'),
        mimetype: 'audio/mpeg',
        ptt: false
      }, { quoted: msg });

      await socket.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
    } catch (error) {
      console.error('[spotify2] Spotify download failed:', error?.message || error);
      await socket.sendMessage(from, {
        text: redDragon('SPOTIFY ERROR', [
          cleanText(error?.message, 'Unable to process this Spotify request right now.', 220)
        ], footer)
      }, { quoted: msg });
      await socket.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
    }
  }
};
