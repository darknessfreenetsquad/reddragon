'use strict';

const path = require('path');
const fs = require('fs');
const axios = require('axios');

const responseStylePath = fs.existsSync(path.resolve(__dirname, '../lib/response-style.js'))
  ? '../lib/response-style'
  : '../../lib/response-style';
const configPath = fs.existsSync(path.resolve(__dirname, '../config.js'))
  ? '../config'
  : '../../config';
const { redDragon } = require(responseStylePath);
const config = require(configPath);

const API_TIMEOUT_MS = 30_000;
const MEDIA_TIMEOUT_MS = 45_000;
const MAX_STORIES_PER_REQUEST = 8;
const MAX_MEDIA_BYTES = 15 * 1024 * 1024;
const MAX_TOTAL_BYTES = 45 * 1024 * 1024;

function getUsername(args) {
  const value = Array.isArray(args) ? args[0] : args;
  const username = String(value || '').trim().replace(/^@/, '');
  return /^[a-zA-Z0-9._]{1,30}$/.test(username) ? username : null;
}

function getStoriesEndpoint(username) {
  const base = new URL(config.APIs?.lol || 'https://api.lolhuman.xyz');
  if (base.protocol !== 'https:' || base.username || base.password) {
    throw new Error('The configured Instagram service must use HTTPS.');
  }

  const endpoint = new URL(`/api/igstory/${encodeURIComponent(username)}`, base);
  return endpoint;
}

function isSafeMediaUrl(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return url.protocol === 'https:' &&
      !url.username && !url.password &&
      !['localhost', 'localhost.localdomain'].includes(host) &&
      !host.endsWith('.localhost') && !host.endsWith('.local') &&
      !host.endsWith('.internal') && !/^127\./.test(host) &&
      !/^10\./.test(host) && !/^192\.168\./.test(host) &&
      !/^169\.254\./.test(host) &&
      !/^172\.(1[6-9]|2\d|3[01])\./.test(host) &&
      !host.includes(':');
  } catch {
    return false;
  }
}

function mediaKind(contentType, mediaUrl) {
  const type = String(contentType || '').split(';')[0].trim().toLowerCase();
  if (type.startsWith('image/')) return 'image';
  if (type.startsWith('video/')) return 'video';

  let pathname = '';
  try {
    pathname = new URL(mediaUrl).pathname.toLowerCase();
  } catch {
    return null;
  }
  if (/\.(jpe?g|png|webp|gif|heic)$/.test(pathname)) return 'image';
  if (/\.(mp4|mov|webm|m4v)$/.test(pathname)) return 'video';
  return null;
}

module.exports = {
  commands: ['igstory', 'ighistoria', 'ighistorias'],

  async run(ctx) {
    const { socket, from, msg, args, prefix = '.', footer } = ctx;
    const username = getUsername(args);

    if (!username) {
      await socket.sendMessage(from, {
        text: redDragon('INSTAGRAM STORIES', [
          'Enter a valid Instagram username.',
          `Usage: ${prefix}igstory <username>`
        ], footer)
      }, { quoted: msg });
      return;
    }

    const apiKey = config.APIKeys?.lol;
    if (!apiKey) {
      await socket.sendMessage(from, {
        text: redDragon('INSTAGRAM STORIES UNAVAILABLE', [
          'The Instagram service API key is not configured.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const { data, status } = await axios.get(getStoriesEndpoint(username).toString(), {
        params: { apikey: apiKey },
        timeout: API_TIMEOUT_MS,
        maxRedirects: 0,
        maxContentLength: 1_000_000,
        headers: { Accept: 'application/json', 'User-Agent': 'RedDragon WhatsApp Bot' },
        validateStatus: () => true
      });
      if (status < 200 || status >= 300) throw new Error('Stories service request failed.');

      const stories = data?.result;
      if (!Array.isArray(stories) || stories.length === 0) {
        await socket.sendMessage(from, {
          text: redDragon('INSTAGRAM STORIES', [
            'No stories were available for that username.'
          ], footer)
        }, { quoted: msg });
        return;
      }

      const selectedStories = stories.slice(0, MAX_STORIES_PER_REQUEST);
      let totalBytes = 0;
      let sentCount = 0;
      let failedCount = 0;

      for (const mediaUrl of selectedStories) {
        if (typeof mediaUrl !== 'string' || !isSafeMediaUrl(mediaUrl)) {
          failedCount++;
          continue;
        }

        try {
          const mediaResponse = await axios.get(mediaUrl, {
            responseType: 'arraybuffer',
            timeout: MEDIA_TIMEOUT_MS,
            maxRedirects: 0,
            maxContentLength: MAX_MEDIA_BYTES,
            maxBodyLength: MAX_MEDIA_BYTES,
            headers: { Accept: 'image/*, video/*', 'User-Agent': 'Mozilla/5.0' },
            validateStatus: statusCode => statusCode >= 200 && statusCode < 300
          });

          const buffer = Buffer.from(mediaResponse.data || []);
          const kind = mediaKind(mediaResponse.headers?.['content-type'], mediaUrl);
          if (!buffer.length || !kind || buffer.length > MAX_MEDIA_BYTES || totalBytes + buffer.length > MAX_TOTAL_BYTES) {
            failedCount++;
            continue;
          }

          totalBytes += buffer.length;
          const caption = redDragon('INSTAGRAM STORIES', ['Story media downloaded.'], footer);
          await socket.sendMessage(from, kind === 'image'
            ? { image: buffer, mimetype: mediaResponse.headers?.['content-type'], caption }
            : { video: buffer, mimetype: mediaResponse.headers?.['content-type'], caption },
          { quoted: msg });
          sentCount++;
        } catch {
          failedCount++;
        }
      }

      const summary = [];
      if (sentCount) summary.push(`Sent ${sentCount} of ${stories.length} available stories.`);
      else summary.push('No supported story media could be downloaded.');
      if (failedCount) summary.push(`${failedCount} item(s) could not be retrieved or were unsupported.`);
      if (stories.length > selectedStories.length) {
        summary.push(`Only the first ${MAX_STORIES_PER_REQUEST} stories are processed per request.`);
      }
      await socket.sendMessage(from, {
        text: redDragon('INSTAGRAM STORIES', summary, footer)
      }, { quoted: msg });
    } catch {
      await socket.sendMessage(from, {
        text: redDragon('INSTAGRAM STORIES FAILED', [
          'The story service could not complete the request. Please try again later.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
