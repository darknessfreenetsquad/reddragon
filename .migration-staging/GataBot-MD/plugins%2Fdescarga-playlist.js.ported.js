'use strict';

const { redDragon } = require('../lib/response-style');

const commands = ['playlist', 'ytbuscar', 'yts', 'ytsearch2'];
const MAX_RESULTS = 5;
const MAX_QUERY_LENGTH = 160;

function cleanText(value, maxLength = 180) {
  return String(value || '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function isYouTubeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && [
      'youtube.com',
      'www.youtube.com',
      'm.youtube.com',
      'youtu.be'
    ].includes(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

async function run(ctx) {
  const { socket, from, msg, args, prefix, footer } = ctx;
  const query = cleanText(Array.isArray(args) ? args.join(' ') : args, MAX_QUERY_LENGTH);

  if (!query) {
    await socket.sendMessage(from, {
      text: redDragon('YOUTUBE SEARCH', [
        `Usage: ${prefix}playlist <video or channel search>`,
        `Example: ${prefix}playlist amapiano mix`
      ], footer)
    }, { quoted: msg });
    return;
  }

  let searchYouTube;
  try {
    // Load lazily so the bot can still start if this optional package is absent.
    searchYouTube = require('yt-search');
    searchYouTube = searchYouTube.default || searchYouTube;
  } catch {
    await socket.sendMessage(from, {
      text: redDragon('YOUTUBE SEARCH UNAVAILABLE', [
        'The optional yt-search package is not installed. This command cannot search until that dependency is provided.'
      ], footer)
    }, { quoted: msg });
    return;
  }

  try {
    const results = await searchYouTube(query);
    const videos = Array.isArray(results && results.videos) ? results.videos : [];
    const lines = [`Search: ${query}`];
    let count = 0;

    for (const video of videos) {
      if (count >= MAX_RESULTS) break;
      if (!video || !isYouTubeUrl(video.url)) continue;

      const title = cleanText(video.title, 140) || 'Untitled video';
      const duration = cleanText(video.timestamp, 24) || 'Duration unavailable';
      count += 1;
      lines.push(
        `${count}. ${title} (${duration})`,
        `${video.url}`,
        `Audio: ${prefix}ytmp3 ${video.url}`,
        `Video: ${prefix}ytmp4 ${video.url}`,
        `Audio file: ${prefix}ytmp3doc ${video.url}`,
        `Video file: ${prefix}ytmp4doc ${video.url}`
      );
    }

    if (!count) lines.push('No matching YouTube videos were found.');

    await socket.sendMessage(from, {
      text: redDragon('YOUTUBE SEARCH RESULTS', lines, footer)
    }, { quoted: msg });
  } catch {
    await socket.sendMessage(from, {
      text: redDragon('YOUTUBE SEARCH ERROR', [
        'The search could not be completed. Please try again later.'
      ], footer)
    }, { quoted: msg });
  }
}

module.exports = { commands, run };
