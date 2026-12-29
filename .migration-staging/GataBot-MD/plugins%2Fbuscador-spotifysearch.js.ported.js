'use strict';

const axios = require('axios');
const { redDragon } = require('../../lib/response-style');

const SPOTIFY_ACCOUNTS_URL = 'https://accounts.spotify.com/api/token';
const SPOTIFY_API_URL = 'https://api.spotify.com/v1';
const RESULT_LIMIT = 10;

module.exports = {
  commands: ['spotifysearch'],

  async run(ctx) {
    const query = Array.isArray(ctx.args) ? ctx.args.join(' ').trim() : String(ctx.args || '').trim();
    const prefix = ctx.prefix || '.';

    if (!query) {
      const text = redDragon('Spotify track search', [
        `Usage: ${prefix}spotifysearch <artist, track, or keywords>`,
        `Example: ${prefix}spotifysearch Tini`
      ], ctx.footer || '');
      return ctx.socket.sendMessage(ctx.from, { text }, { quoted: ctx.msg });
    }

    const clientId = process.env.SPOTIFY_CLIENT_ID;
    const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      const text = redDragon('Spotify search is not configured', [
        'Set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in the bot environment.'
      ], ctx.footer || '');
      return ctx.socket.sendMessage(ctx.from, { text }, { quoted: ctx.msg });
    }

    try {
      const token = await getSpotifyAccessToken(clientId, clientSecret);
      const response = await axios.get(`${SPOTIFY_API_URL}/search`, {
        params: { q: query, type: 'track', limit: RESULT_LIMIT },
        headers: { Authorization: `Bearer ${token}` },
        timeout: 15000
      });

      const tracks = response.data?.tracks?.items || [];
      if (tracks.length === 0) {
        const text = redDragon('No Spotify results', [`No tracks matched “${query}”.`], ctx.footer || '');
        return ctx.socket.sendMessage(ctx.from, { text }, { quoted: ctx.msg });
      }

      const lines = tracks.map((track, index) => {
        const artists = (track.artists || []).map(artist => artist.name).join(', ') || 'Unknown artist';
        return [
          `*${index + 1}. ${track.name || 'Untitled'}*`,
          `Artist: ${artists}`,
          `Album: ${track.album?.name || 'Unknown album'}`,
          `Duration: ${formatDuration(track.duration_ms)}`,
          `Link: ${track.external_urls?.spotify || 'Unavailable'}`
        ].join('\n');
      });
      const caption = redDragon(`Spotify search: ${query}`, lines, ctx.footer || '');
      const albumImage = tracks[0]?.album?.images?.[0]?.url;

      if (albumImage) {
        try {
          return await ctx.socket.sendMessage(ctx.from, {
            image: { url: albumImage },
            caption
          }, { quoted: ctx.msg });
        } catch (_) {
          // Fall back to text if the remote album artwork cannot be sent.
        }
      }

      return ctx.socket.sendMessage(ctx.from, { text: caption }, { quoted: ctx.msg });
    } catch (_) {
      const text = redDragon('Spotify search failed', [
        'The Spotify service could not complete this search. Please try again later.'
      ], ctx.footer || '');
      return ctx.socket.sendMessage(ctx.from, { text }, { quoted: ctx.msg });
    }
  }
};

async function getSpotifyAccessToken(clientId, clientSecret) {
  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const response = await axios.post(
    SPOTIFY_ACCOUNTS_URL,
    'grant_type=client_credentials',
    {
      headers: {
        Authorization: `Basic ${credentials}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      timeout: 15000
    }
  );
  return response.data.access_token;
}

function formatDuration(milliseconds) {
  const totalSeconds = Math.floor((Number(milliseconds) || 0) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
