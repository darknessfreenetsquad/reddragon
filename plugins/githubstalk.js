'use strict';
const axios = require('axios');
const { redDragon } = require('../lib/response-style');
module.exports = {
  commands: ['githubstalk', 'ghstalk'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const username = String(args?.[0] || '').trim().replace(/^@/, '');
    if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(username)) {
      await socket.sendMessage(from, { text: redDragon('GITHUB PROFILE', ['Usage: .githubstalk <username>', 'Example: .githubstalk torvalds'], footer) }, { quoted: msg });
      return;
    }
    try {
      const { data } = await axios.get('https://api.github.com/users/' + encodeURIComponent(username), { timeout: 15000, headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'RED-XMD' } });
      const lines = [
        'Username: @' + data.login, 'Name: ' + (data.name || 'Not set'),
        'Bio: ' + (data.bio || 'Not set'), 'Repositories: ' + data.public_repos,
        'Followers: ' + data.followers, 'Following: ' + data.following,
        'Location: ' + (data.location || 'Not set'), 'Company: ' + (data.company || 'Not set'),
        'Created: ' + (data.created_at ? data.created_at.slice(0, 10) : 'Unknown'),
        'Profile: ' + data.html_url
      ];
      if (data.blog) lines.push('Website: ' + data.blog);
      await socket.sendMessage(from, { image: { url: data.avatar_url }, caption: redDragon('GITHUB PROFILE', lines, footer) }, { quoted: msg });
    } catch (error) {
      const message = error.response?.status === 404 ? 'That GitHub username was not found.' : error.response?.status === 403 ? 'GitHub rate limit reached. Try again later.' : 'GitHub is unavailable right now. Please try again later.';
      await socket.sendMessage(from, { text: redDragon('GITHUB LOOKUP FAILED', [message], footer) }, { quoted: msg });
    }
  }
};
