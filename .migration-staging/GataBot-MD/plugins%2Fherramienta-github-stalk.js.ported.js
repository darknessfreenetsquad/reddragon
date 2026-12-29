'use strict';

const https = require('https');
const { redDragon } = require('../lib/response-style');

const COMMANDS = ['githubstalk'];
const GITHUB_API_BASE = 'https://api.github.com/users/';
const MAX_RESPONSE_BYTES = 1024 * 1024;

async function run(ctx) {
  const { socket, from, msg, args, prefix = '.', footer = '' } = ctx;
  const username = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();

  if (!username) {
    return sendText(
      ctx,
      redDragon('GitHub profile lookup', [`Usage: ${prefix}githubstalk <username>`], footer)
    );
  }

  if (!/^(?!-)(?!.*--)[A-Za-z0-9-]{1,39}(?<!-)$/.test(username)) {
    return sendText(
      ctx,
      redDragon('Invalid GitHub username', ['Use a username containing only letters, numbers, or single hyphens (up to 39 characters).'], footer)
    );
  }

  try {
    const profile = await fetchGitHubUser(username);
    const lines = [
      `Username: ${display(profile.login)}`,
      `Name: ${display(profile.name)}`,
      `Bio: ${display(profile.bio)}`,
      `Company: ${display(profile.company)}`,
      `Email: ${display(profile.email)}`,
      `Public repositories: ${display(profile.public_repos)}`,
      `Followers: ${display(profile.followers)}`,
      `Following: ${display(profile.following)}`,
      `Blog: ${display(profile.blog)}`,
      `Location: ${display(profile.location)}`,
      `Profile: ${display(profile.html_url)}`
    ];

    return sendText(ctx, redDragon('GitHub profile', lines, footer));
  } catch (error) {
    const message = error.code === 'NOT_FOUND'
      ? 'That GitHub username was not found.'
      : 'GitHub could not be reached or returned an error. Please try again later.';
    return sendText(ctx, redDragon('GitHub lookup failed', [message], footer));
  }
}

function sendText(ctx, text) {
  const options = ctx.msg ? { quoted: ctx.msg } : undefined;
  return ctx.socket.sendMessage(ctx.from, { text }, options);
}

function display(value) {
  if (value === null || value === undefined || value === '') return 'Not provided';
  return String(value).replace(/[\r\n\t]+/g, ' ').slice(0, 300);
}

function fetchGitHubUser(username) {
  return new Promise((resolve, reject) => {
    const request = https.get(`${GITHUB_API_BASE}${encodeURIComponent(username)}`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'REDDRAGON-Baileys-Bot'
      },
      timeout: 8000
    }, response => {
      let body = '';
      let bytes = 0;

      response.setEncoding('utf8');
      response.on('data', chunk => {
        bytes += Buffer.byteLength(chunk);
        if (bytes > MAX_RESPONSE_BYTES) {
          response.destroy(new Error('Response exceeded size limit'));
          return;
        }
        body += chunk;
      });
      response.on('end', () => {
        if (response.statusCode === 404) {
          const error = new Error('GitHub user not found');
          error.code = 'NOT_FOUND';
          reject(error);
          return;
        }
        if (response.statusCode !== 200) {
          reject(new Error(`GitHub API returned HTTP ${response.statusCode}`));
          return;
        }
        try {
          resolve(JSON.parse(body));
        } catch (error) {
          reject(error);
        }
      });
    });

    request.on('timeout', () => request.destroy(new Error('GitHub API request timed out')));
    request.on('error', reject);
  });
}

module.exports = { commands: COMMANDS, run };
