'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

const DEEZER_SEARCH_URL = 'https://api.deezer.com/search';
const LYRICS_API_BASE = 'https://api.lyrics.ovh/v1';
const REQUEST_TIMEOUT_MS = 12000;
const MAX_QUERY_LENGTH = 180;
const MAX_LYRICS_LENGTH = 5000;

function cleanText(value, fallback = '') {
  return String(value || fallback).replace(/[\r\n]+/g, ' ').trim();
}

function getQuery(args) {
  const raw = Array.isArray(args) ? args.join(' ') : String(args || '');
  return raw.trim().slice(0, MAX_QUERY_LENGTH);
}

async function findTrack(query) {
  const response = await axios.get(DEEZER_SEARCH_URL, {
    timeout: REQUEST_TIMEOUT_MS,
    params: { q: query, limit: 1 },
    headers: { Accept: 'application/json' }
  });
  const track = response.data?.data?.[0];
  if (!track?.title || !track?.artist?.name) return null;

  return {
    title: cleanText(track.title, 'Unknown title'),
    artist: cleanText(track.artist.name, 'Unknown artist'),
    artwork: track.album?.cover_medium || track.album?.cover || null,
    preview: typeof track.preview === 'string' && /^https:\/\//i.test(track.preview) ? track.preview : null
  };
}

async function findLyrics(track) {
  const url = `${LYRICS_API_BASE}/${encodeURIComponent(track.artist)}/${encodeURIComponent(track.title)}`;
  const response = await axios.get(url, {
    timeout: REQUEST_TIMEOUT_MS,
    headers: { Accept: 'application/json' },
    validateStatus: status => status >= 200 && status < 500
  });
  const lyrics = response.data?.lyrics;
  return typeof lyrics === 'string' ? lyrics.trim() : '';
}

module.exports = {
  commands: ['lyrics', 'lyric', 'letra', 'lirik'],
  async run(ctx) {
    const { socket, from, msg, args, prefix, footer } = ctx;
    const query = getQuery(args);
    const commandPrefix = prefix || '.';

    if (!query) {
      await socket.sendMessage(from, {
        text: redDragon('LYRICS SEARCH', [
          `Usage: ${commandPrefix}lyrics <song title or artist>`,
          `Example: ${commandPrefix}lyrics Billie Eilish bored`
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const track = await findTrack(query);
      if (!track) {
        await socket.sendMessage(from, {
          text: redDragon('LYRICS SEARCH', ['No matching song was found. Try a different title or artist.'], footer)
        }, { quoted: msg });
        return;
      }

      const lyrics = await findLyrics(track);
      if (!lyrics) {
        await socket.sendMessage(from, {
          text: redDragon('LYRICS SEARCH', [
            `Title: ${track.title}`,
            `Artist: ${track.artist}`,
            'Lyrics are not available for this track.'
          ], footer)
        }, { quoted: msg });
        return;
      }

      const body = lyrics.length > MAX_LYRICS_LENGTH
        ? `${lyrics.slice(0, MAX_LYRICS_LENGTH)}\n\n[ Lyrics truncated ]`
        : lyrics;
      const lines = [
        `Title: ${track.title}`,
        `Artist: ${track.artist}`,
        '',
        body
      ];
      if (track.preview) lines.push('', `Preview: ${track.preview}`);

      if (track.artwork) {
        try {
          await socket.sendMessage(from, {
            image: { url: track.artwork },
            caption: redDragon('SONG LYRICS', [
              `Title: ${track.title}`,
              `Artist: ${track.artist}`
            ], footer)
          }, { quoted: msg });
        } catch (imageError) {
          console.warn('[LYRICS] Artwork delivery failed:', imageError.message);
        }
      }
      await socket.sendMessage(from, { text: redDragon('SONG LYRICS', lines, footer) }, { quoted: msg });
    } catch (error) {
      console.error('[LYRICS] Lookup failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('LYRICS ERROR', [
          'Lyrics could not be retrieved right now. Please try again later.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
