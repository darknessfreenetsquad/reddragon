'use strict';

const axios = require('axios');
const cheerio = require('cheerio');

class LyricsNotFoundError extends Error {
  constructor(song) {
    super(`No lyrics were found for "${song}".`);
    this.name = 'LyricsNotFoundError';
  }
}

/**
 * Search Google for a song and extract its lyrics and available song details.
 * This is a library function; command registration and chat replies belong in
 * a separate plugin that calls it.
 *
 * @param {string} song Song title or search phrase.
 * @returns {Promise<object>} Extracted lyrics and song metadata.
 */
async function searchLyrics(song) {
  if (typeof song !== 'string' || !song.trim()) {
    throw new TypeError('A song title or search phrase is required.');
  }

  const query = song.trim();
  const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(`${query} song lyrics`)}`;
  const { data } = await axios.get(searchUrl, {
    timeout: 15000,
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/89.0.4389.82 Safari/537.36',
    },
  });
  const $ = cheerio.load(data);

  const lyricLines = $('div[jsname="WbKHeb"] span')
    .map((_, element) => $(element).text())
    .get();

  if (lyricLines.length === 0) {
    throw new LyricsNotFoundError(query);
  }

  const artist = $('div.rVusze span:contains("Artist") + span a').text();
  const album = $('div[data-attrid="kc:/music/recording_cluster:first album"] a').text();
  const releaseDate = $('div.rVusze span:contains("Release date") + span span').text();

  let genres = $('div.rVusze span')
    .filter((_, element) => /Genre|Genres/.test($(element).text()))
    .next('span')
    .find('a')
    .map((_, element) => $(element).text())
    .get();

  if (genres.length === 0) {
    genres = 'Not specified';
  }

  const platforms = [];
  $('.PZPZlf.P8aK7e.Cdj8sf.tpa-ci').each(function collectPlatform() {
    platforms.push({
      name: $(this).find('.i3LlFf').text(),
      link: $(this).find('a.JkUS4b.brKmxb').attr('href'),
    });
  });

  const relatedSongs = [];
  let relatedCount = 0;
  $('div[data-md="277"] a').each(function collectRelatedSong() {
    if (relatedCount >= 3) return;

    let title = $(this).find('.f3LoEf.OSrXXb').text();
    const relatedArtist = $(this).find('.XaIwc.ApHyTb.OSrXXb.C5w57c').text();
    title = title.replace(/^Lyrics for\s+/i, '');
    relatedSongs.push({ title, artist: relatedArtist });
    relatedCount += 1;
  });

  return {
    title: query,
    artist,
    album,
    releaseDate,
    genres,
    platforms,
    relatedSongs,
    lyrics: lyricLines.join('\n'),
  };
}

module.exports = searchLyrics;
module.exports.LyricsNotFoundError = LyricsNotFoundError;
