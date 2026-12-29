'use strict';

const https = require('https');
const { redDragon } = require('../lib/response-style');

const REPOSITORY_API = 'https://api.github.com/repos/GataNina-Li/GataBot-MD';
const REPOSITORY_URL = 'https://github.com/GataNina-Li/GataBot-MD';

function getRepositoryInfo() {
  return new Promise((resolve, reject) => {
    const request = https.get(REPOSITORY_API, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'RedDragon-Bot-Status'
      },
      timeout: 6000
    }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => {
        body += chunk;
        if (body.length > 1024 * 1024) {
          response.destroy(new Error('GitHub API response exceeded the size limit.'));
        }
      });
      response.on('end', () => {
        if (response.statusCode !== 200) {
          reject(new Error(`GitHub API returned HTTP ${response.statusCode || 'error'}.`));
          return;
        }
        try {
          resolve(JSON.parse(body));
        } catch (error) {
          reject(new Error('GitHub API returned invalid JSON.'));
        }
      });
    });

    request.on('timeout', () => request.destroy(new Error('GitHub API request timed out.')));
    request.on('error', reject);
  });
}

function formatRuntime(totalSeconds) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;
  return `${days}d ${hours}h ${minutes}m ${remainingSeconds}s`;
}

function cleanText(value, fallback = '—') {
  if (value === undefined || value === null || value === '') return fallback;
  return String(value).replace(/[\r\n]+/g, ' ').slice(0, 160);
}

function formatUpdatedAt(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: 'UTC'
  }).format(date) + ' UTC';
}

module.exports = {
  commands: ['runtime', 'sc', 'activo'],

  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    let repository;
    let apiNote;

    try {
      repository = await getRepositoryInfo();
    } catch (error) {
      // Keep the runtime command useful when GitHub is unavailable.
      apiNote = 'Repository statistics are temporarily unavailable.';
    }

    const lines = [
      `Repository: ${cleanText(repository && repository.name, 'GataBot-MD')}`,
      `Watchers: ${cleanText(repository && repository.watchers_count)}`,
      `Last updated: ${formatUpdatedAt(repository && repository.updated_at)}`,
      `URL: ${cleanText(repository && repository.html_url, REPOSITORY_URL)}`,
      `Forks: ${cleanText(repository && repository.forks_count)} · Stars: ${cleanText(repository && repository.stargazers_count)} · Open issues: ${cleanText(repository && repository.open_issues_count)}`,
      `Uptime: ${formatRuntime(process.uptime())}`
    ];
    if (apiNote) lines.push(apiNote);

    const text = redDragon('BOT STATUS', lines, footer);
    await socket.sendMessage(from, { text }, { quoted: msg });
  }
};
