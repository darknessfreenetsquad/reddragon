'use strict';

const https = require('https');
const { redDragon } = require('../../lib/response-style');

const API_BASE = 'https://api.jikan.moe/v4/anime';
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 12000;

function requestJson(url) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, { headers: { Accept: 'application/json', 'User-Agent': 'RedDragonBot/1.0' } }, response => {
      let body = '';
      let received = 0;

      response.setEncoding('utf8');
      response.on('data', chunk => {
        received += Buffer.byteLength(chunk, 'utf8');
        if (received > MAX_RESPONSE_BYTES) {
          request.destroy(new Error('The anime service returned an oversized response.'));
          return;
        }
        body += chunk;
      });
      response.on('end', () => {
        if (response.statusCode < 200 || response.statusCode >= 300) {
          reject(new Error(`Anime service returned HTTP ${response.statusCode}.`));
          return;
        }
        try {
          resolve(JSON.parse(body));
        } catch {
          reject(new Error('Anime service returned invalid data.'));
        }
      });
    });

    request.setTimeout(REQUEST_TIMEOUT_MS, () => request.destroy(new Error('Anime service request timed out.')));
    request.on('error', reject);
  });
}

function valueOrUnknown(value) {
  if (value === null || value === undefined || value === '') return 'Not available';
  return String(value);
}

function shortText(value, maxLength = 520) {
  const text = String(value || '').trim();
  if (!text) return 'Not available';
  return text.length > maxLength ? `${text.slice(0, maxLength - 1).trimEnd()}…` : text;
}

function makeReport(anime, footer) {
  const aired = anime.aired && anime.aired.from
    ? new Date(anime.aired.from).toLocaleDateString('en', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })
    : 'Not available';
  const trailerUrl = anime.trailer && anime.trailer.url ? anime.trailer.url : 'Not available';
  const lines = [
    `Title: ${valueOrUnknown(anime.title)}`,
    `Episodes: ${valueOrUnknown(anime.episodes)}`,
    `Source: ${valueOrUnknown(anime.source)}`,
    `First aired: ${aired}`,
    `Popularity rank: ${valueOrUnknown(anime.popularity)}`,
    `Favorites: ${valueOrUnknown(anime.favorites)}`,
    `Duration: ${valueOrUnknown(anime.duration)}`,
    `Rating: ${valueOrUnknown(anime.rating)}`,
    `Trailer: ${trailerUrl}`,
    `More information: ${valueOrUnknown(anime.url)}`,
    '',
    `Background: ${shortText(anime.background, 360)}`,
    `Synopsis: ${shortText(anime.synopsis, 520)}`
  ];
  return redDragon('ANIME INFORMATION', lines, footer);
}

module.exports = {
  commands: ['anime', 'animeinfo'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const query = Array.isArray(args) ? args.join(' ').trim().slice(0, 120) : '';

    if (!query) {
      await socket.sendMessage(from, {
        text: redDragon('ANIME INFORMATION', ['Enter an anime title to search.', 'Example: .anime Naruto'], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const url = new URL(API_BASE);
      url.searchParams.set('q', query);
      url.searchParams.set('limit', '1');
      const response = await requestJson(url);
      const anime = response && Array.isArray(response.data) ? response.data[0] : null;

      if (!anime) {
        await socket.sendMessage(from, {
          text: redDragon('ANIME INFORMATION', [`No anime results found for: ${query}`], footer)
        }, { quoted: msg });
        return;
      }

      const caption = makeReport(anime, footer);
      const imageUrl = anime.images && anime.images.jpg && anime.images.jpg.image_url;
      if (typeof imageUrl === 'string' && /^https:\/\//i.test(imageUrl)) {
        try {
          await socket.sendMessage(from, { image: { url: imageUrl }, caption }, { quoted: msg });
          return;
        } catch {
          // Fall back to a text-only response if the remote poster cannot be sent.
        }
      }
      await socket.sendMessage(from, { text: caption }, { quoted: msg });
    } catch {
      await socket.sendMessage(from, {
        text: redDragon('ANIME INFORMATION', ['The anime search service is unavailable right now. Please try again later.'], footer)
      }, { quoted: msg });
    }
  }
};
