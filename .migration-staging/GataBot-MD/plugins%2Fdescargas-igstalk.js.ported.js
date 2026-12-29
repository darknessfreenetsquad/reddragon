'use strict';

const path = require('path');
const fs = require('fs');
const axios = require('axios');

// Resolve helpers both from this staging folder and after installation under plugins/.
const responseStylePath = fs.existsSync(path.resolve(__dirname, '../lib/response-style.js'))
  ? '../lib/response-style'
  : '../../lib/response-style';
const configPath = fs.existsSync(path.resolve(__dirname, '../config.js'))
  ? '../config'
  : '../../config';
const { redDragon } = require(responseStylePath);
const config = require(configPath);

const REQUEST_TIMEOUT_MS = 20_000;
const MAX_USERNAME_LENGTH = 30;

function getUsername(args) {
  const raw = Array.isArray(args) ? args[0] : args;
  const username = String(raw || '').trim().replace(/^@/, '');
  if (username.length > MAX_USERNAME_LENGTH || !/^[a-zA-Z0-9._]+$/.test(username)) return null;
  return username;
}

function getProfileEndpoint(username) {
  const baseUrl = new URL(config.APIs?.lol || 'https://api.lolhuman.xyz');
  if (baseUrl.protocol !== 'https:' || baseUrl.username || baseUrl.password) {
    throw new Error('The configured profile service must use HTTPS.');
  }
  return new URL(`/api/stalkig/${encodeURIComponent(username)}`, baseUrl);
}

function displayValue(value, fallback = 'Not provided') {
  if (value === undefined || value === null || value === '') return fallback;
  return String(value).replace(/[\r\n]+/g, ' ').slice(0, 1000);
}

module.exports = {
  commands: ['igstalk', 'verig', 'igver'],

  async run(ctx) {
    const { socket, from, msg, args, prefix = '.', footer } = ctx;
    const username = getUsername(args);

    if (!username) {
      await socket.sendMessage(from, {
        text: redDragon('INSTAGRAM PROFILE', [
          'Enter a valid Instagram username.',
          `Usage: ${prefix}igstalk <username>`
        ], footer)
      }, { quoted: msg });
      return;
    }

    const apiKey = config.APIKeys?.lol;
    if (!apiKey) {
      await socket.sendMessage(from, {
        text: redDragon('INSTAGRAM PROFILE UNAVAILABLE', [
          'The configured profile service API key is missing.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const response = await axios.get(getProfileEndpoint(username).toString(), {
        params: { apikey: apiKey },
        timeout: REQUEST_TIMEOUT_MS,
        maxRedirects: 0,
        maxContentLength: 1_000_000,
        headers: { Accept: 'application/json', 'User-Agent': 'RedDragon WhatsApp Bot' },
        validateStatus: status => status >= 200 && status < 300
      });

      const profile = response.data?.result;
      if (!profile || typeof profile !== 'object') {
        await socket.sendMessage(from, {
          text: redDragon('INSTAGRAM PROFILE', [
            'No profile information was returned for that username.'
          ], footer)
        }, { quoted: msg });
        return;
      }

      const resultUsername = displayValue(profile.username, username).replace(/^@/, '');
      const lines = [
        `Username: @${resultUsername}`,
        `Name: ${displayValue(profile.fullname)}`,
        `Profile: https://www.instagram.com/${encodeURIComponent(resultUsername)}/`,
        `Followers: ${displayValue(profile.followers)}`,
        `Following: ${displayValue(profile.following)}`,
        `Posts: ${displayValue(profile.post)}`,
        `Bio: ${displayValue(profile.bio)}`
      ];

      await socket.sendMessage(from, {
        text: redDragon('INSTAGRAM PROFILE', lines, footer)
      }, { quoted: msg });
    } catch {
      await socket.sendMessage(from, {
        text: redDragon('INSTAGRAM PROFILE FAILED', [
          'The profile service could not complete the request. Please try again later.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
