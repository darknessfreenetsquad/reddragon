'use strict';

const axios = require('axios');
const { redDragon, cleanFileName } = require('../lib/response-style');

const MAX_BYTES = 100 * 1024 * 1024;

function parseGitHubRepo(input) {
  let parsed;
  try { parsed = new URL(input); } catch { throw new Error('Enter a valid GitHub repository URL.'); }
  if (parsed.hostname.toLowerCase() !== 'github.com') throw new Error('Only github.com repository links are supported.');
  const parts = parsed.pathname.split('/').filter(Boolean);
  if (parts.length < 2) throw new Error('Use a repository URL such as https://github.com/owner/repo.');
  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, '');
  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) throw new Error('Invalid GitHub owner or repository name.');
  const branch = parts[2] === 'tree' && parts[3] ? parts[3] : null;
  return { owner, repo, branch };
}

module.exports = {
  commands: ['gitclone', 'clonerepo', 'repoclonar'],
  parseGitHubRepo,
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    if (!args[0]) {
      await socket.sendMessage(from, { text: redDragon('GITHUB REPOSITORY', ['Usage: .gitclone <GitHub URL>', 'Example: .gitclone https://github.com/owner/repo'], footer) }, { quoted: msg });
      return;
    }
    try {
      const { owner, repo, branch } = parseGitHubRepo(args[0]);
      const metadata = await axios.get('https://api.github.com/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo), {
        timeout: 20000, headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'RED-XMD' }
      });
      const ref = branch || metadata.data.default_branch || 'main';
      const archiveUrl = 'https://api.github.com/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo) + '/zipball/' + encodeURIComponent(ref);
      const response = await axios.get(archiveUrl, {
        responseType: 'arraybuffer', timeout: 60000, maxRedirects: 5,
        maxContentLength: MAX_BYTES, maxBodyLength: MAX_BYTES,
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'RED-XMD' }
      });
      const buffer = Buffer.from(response.data || []);
      if (!buffer.length || buffer.length > MAX_BYTES) throw new Error('Repository archive is empty or exceeds the 100 MB limit.');
      const fileName = cleanFileName(repo + '-' + ref.replace(/[^A-Za-z0-9_.-]/g, '-') + '.zip');
      await socket.sendMessage(from, {
        document: buffer, mimetype: 'application/zip', fileName,
        caption: redDragon('GITHUB CLONE', [
          owner + '/' + repo,
          'Branch: ' + ref,
          'Size: ' + (buffer.length / (1024 * 1024)).toFixed(2) + ' MB'
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      const detail = error.response?.status === 404 ? 'Repository or branch not found, or it is private.' : (error.message || 'GitHub download failed.');
      await socket.sendMessage(from, { text: redDragon('GITHUB CLONE ERROR', [detail], footer) }, { quoted: msg });
    }
  }
};