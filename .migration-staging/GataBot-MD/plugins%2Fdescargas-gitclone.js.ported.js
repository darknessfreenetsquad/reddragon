'use strict';

const { redDragon } = require('../../lib/response-style');

const MAX_ARCHIVE_BYTES = 25 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 45_000;

function parseGitHubRepository(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  if (url.protocol !== 'https:' || url.hostname.toLowerCase() !== 'github.com') return null;

  const parts = url.pathname.split('/').filter(Boolean);
  if (parts.length !== 2) return null;

  const owner = parts[0];
  const repository = parts[1].replace(/\.git$/i, '');
  const validSegment = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
  if (!validSegment.test(owner) || !validSegment.test(repository)) return null;

  return { owner, repository };
}

async function readLimitedBody(response) {
  const declaredLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_ARCHIVE_BYTES) {
    throw new Error('The repository archive exceeds the 25 MiB download limit.');
  }

  if (!response.body) throw new Error('GitHub returned an empty response.');

  const reader = response.body.getReader();
  const chunks = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_ARCHIVE_BYTES) {
        await reader.cancel();
        throw new Error('The repository archive exceeds the 25 MiB download limit.');
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }

  if (totalBytes === 0) throw new Error('GitHub returned an empty archive.');
  return Buffer.concat(chunks, totalBytes);
}

module.exports = {
  commands: ['gitclone', 'clonarepo', 'clonarrepo', 'repoclonar'],
  async run(ctx) {
    const { socket, from, msg, args, prefix, footer } = ctx;
    const repository = parseGitHubRepository(args?.[0] || '');

    if (!args?.[0]) {
      await socket.sendMessage(from, {
        text: redDragon('GITHUB REPOSITORY DOWNLOAD', [
          `Usage: ${prefix || '.'}gitclone <https://github.com/owner/repository>`
        ], footer)
      }, { quoted: msg });
      return;
    }

    if (!repository) {
      await socket.sendMessage(from, {
        text: redDragon('INVALID GITHUB URL', [
          'Provide an HTTPS GitHub repository link in the form https://github.com/owner/repository.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const archiveUrl = `https://api.github.com/repos/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.repository)}/zipball`;
      const response = await fetch(archiveUrl, {
        method: 'GET',
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'REDDRAGON-Bot-Repository-Downloader'
        },
        redirect: 'follow',
        signal: controller.signal
      });

      if (!response.ok) {
        throw new Error(`GitHub could not provide this archive (HTTP ${response.status}).`);
      }

      const contentType = String(response.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html') || contentType.includes('application/json')) {
        throw new Error('GitHub returned an error response instead of a ZIP archive.');
      }

      const archive = await readLimitedBody(response);
      const filename = `${repository.owner}-${repository.repository}.zip`;
      await socket.sendMessage(from, {
        document: archive,
        mimetype: 'application/zip',
        fileName: filename,
        caption: 'GitHub repository archive downloaded. The archive has not been opened or executed.'
      }, { quoted: msg });
    } catch (error) {
      const reason = error?.name === 'AbortError'
        ? 'The GitHub request timed out. Please try again later.'
        : (error?.message || 'The repository archive could not be downloaded.');
      console.error('GitHub repository download failed:', reason);
      await socket.sendMessage(from, {
        text: redDragon('DOWNLOAD FAILED', [reason], footer)
      }, { quoted: msg });
    } finally {
      clearTimeout(timeout);
    }
  }
};
