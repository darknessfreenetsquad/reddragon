'use strict';

// Staging port of GataBot-MD's Twitter video downloader.
// Configure TWITTER_DOWNLOAD_API_BASE to a trusted HTTPS service implementing
// /download/twitterv2?url=<tweet URL> and returning data.description and
// data.media[0].videos[0].url. This plugin does not call an implicit API host.
const { URL } = require('node:url');

let redDragon;
try {
  ({ redDragon } = require('../lib/response-style'));
} catch {
  // The staged file is nested under .migration-staging; active plugins use
  // the first path above when this module is eventually placed in plugins/.
  ({ redDragon } = require('../../lib/response-style'));
}

const COMMANDS = ['tw', 'dltw', 'twit', 'twitter', 'twitterdl', 'twitterx', 'x', 'tx', 'ttx'];
const TWITTER_STATUS_URL = /^https?:\/\/(?:www\.)?twitter\.com\/(\w+)\/status\/(\d+)(?:[/?#].*)?$/i;

function themed(title, lines, footer) {
  return redDragon(title, lines, footer || '© RED DRAGON');
}

function isHttpsUrl(value) {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

async function run(ctx) {
  const { socket, from, msg, args = [], prefix = '.', footer = '' } = ctx;
  const tweetUrl = args.join(' ').trim();

  if (!tweetUrl) {
    return socket.sendMessage(from, {
      text: themed('Twitter video downloader', [`Usage: ${prefix}tw https://twitter.com/user/status/1234567890`], footer)
    }, { quoted: msg });
  }

  if (!TWITTER_STATUS_URL.test(tweetUrl)) {
    return socket.sendMessage(from, {
      text: themed('Invalid link', ['Provide a valid twitter.com status URL.'], footer)
    }, { quoted: msg });
  }

  const apiBase = process.env.TWITTER_DOWNLOAD_API_BASE;
  if (!apiBase || !isHttpsUrl(apiBase)) {
    return socket.sendMessage(from, {
      text: themed('Downloader unavailable', ['Set TWITTER_DOWNLOAD_API_BASE to a trusted HTTPS downloader API before using this command.'], footer)
    }, { quoted: msg });
  }

  try {
    const endpoint = new URL(`${apiBase.replace(/\/+$/, '')}/download/twitterv2`);
    endpoint.searchParams.set('url', tweetUrl);

    const response = await fetch(endpoint, { headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error(`Download API returned HTTP ${response.status}`);

    const payload = await response.json();
    const description = String(payload?.data?.description || 'Twitter video').replace(/https?:\/\/t\.co\/\w+/gi, '').trim();
    const mediaUrl = payload?.data?.media?.[0]?.videos?.[0]?.url;
    if (typeof mediaUrl !== 'string' || !isHttpsUrl(mediaUrl)) {
      throw new Error('The API response did not contain a valid HTTPS video URL');
    }

    await socket.sendMessage(from, {
      video: { url: mediaUrl },
      caption: themed('Twitter video', [description || 'Video downloaded successfully.'], footer),
      mimetype: 'video/mp4'
    }, { quoted: msg });
  } catch (error) {
    console.error('[twitter-downloader] Download failed:', error);
    await socket.sendMessage(from, {
      text: themed('Download failed', ['The video could not be retrieved. Check the link and configured downloader service, then try again.'], footer)
    }, { quoted: msg });
  }
}

module.exports = { commands: COMMANDS, async run(ctx) { return run(ctx); } };
