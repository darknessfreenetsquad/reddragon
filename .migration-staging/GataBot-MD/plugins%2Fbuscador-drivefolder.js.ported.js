'use strict';

const { redDragon } = require('../../lib/response-style');

const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_OUTPUT_ITEMS = 40;
const MAX_LABEL_LENGTH = 120;
const DRIVE_ORIGIN = 'https://drive.google.com';

function validateDriveFolderUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Enter a valid Google Drive folder URL.');
  }

  if (url.protocol !== 'https:' || url.hostname !== 'drive.google.com' ||
      url.username || url.password || url.port ||
      !/^\/drive\/folders\/[A-Za-z0-9_-]+(?:\/|$)/.test(url.pathname)) {
    throw new Error('Use a public folder URL from https://drive.google.com/drive/folders/.');
  }

  return url;
}

async function readLimitedText(response) {
  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_RESPONSE_BYTES) {
    throw new Error('The Drive page is too large to inspect safely.');
  }

  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw new Error('The Drive page is too large to inspect safely.');
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks, size).toString('utf8');
}

async function fetchDrivePage(startUrl) {
  let url = validateDriveFolderUrl(startUrl);

  for (let redirects = 0; redirects <= 3; redirects++) {
    const response = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
      headers: { accept: 'text/html' }
    });

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      await response.body?.cancel();
      if (!location || redirects === 3) throw new Error('The Drive page redirected too many times.');
      const nextUrl = new URL(location, url);
      if (nextUrl.origin !== DRIVE_ORIGIN) {
        throw new Error('The Drive page redirected outside Google Drive.');
      }
      url = validateDriveFolderUrl(nextUrl.href);
      continue;
    }

    if (!response.ok) throw new Error(`Google Drive returned HTTP ${response.status}.`);
    const contentType = response.headers.get('content-type') || '';
    if (contentType && !/^(text\/html|text\/plain|application\/xhtml\+xml)(?:;|$)/i.test(contentType)) {
      throw new Error('Google Drive did not return a readable folder page.');
    }
    return readLimitedText(response);
  }

  throw new Error('The Drive page could not be loaded.');
}

function extractEntries(pageText, folderUrl) {
  // Drive sometimes serializes these links with escaped forward slashes.
  const text = pageText.replace(/\\\//g, '/');
  const folderIds = [...text.matchAll(/https:\/\/drive\.google\.com\/drive\/folders\/([A-Za-z0-9_-]+)/g)]
    .map(match => match[1]);
  const fileIds = [...text.matchAll(/https:\/\/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/g)]
    .map(match => match[1]);
  const currentFolderId = folderUrl.pathname.match(/^\/drive\/folders\/([A-Za-z0-9_-]+)/)?.[1];
  const unique = values => [...new Set(values)];
  const entries = [
    ...unique(folderIds).filter(id => id !== currentFolderId).map(id => ({
      id,
      type: 'Folder',
      url: `${DRIVE_ORIGIN}/drive/folders/${id}`
    })),
    ...unique(fileIds).map(id => ({
      id,
      type: 'File',
      url: `${DRIVE_ORIGIN}/file/d/${id}/view`
    }))
  ];

  // Keep the source plugin's serialized-name extraction where available;
  // fall back to the item type and ID if Google changes its page markup.
  const names = [...text.matchAll(/(?<=\\x22\\x5d,\\x22)(.*?)(?=\\x22)/g)]
    .map(match => match[1].replace(/\\u[0-9a-f]{4}/gi, '').replace(/[\r\n\t]/g, ' ').trim())
    .filter(Boolean);

  return entries.map((entry, index) => {
    const label = (names[index] || `${entry.type} ${entry.id}`)
      .replace(/[*_~`]/g, '')
      .slice(0, MAX_LABEL_LENGTH);
    return `${entry.type}: ${label}\n${entry.url}`;
  });
}

module.exports = {
  commands: ['drivefolder'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const suppliedUrl = args[0];
    if (!suppliedUrl) {
      await socket.sendMessage(from, {
        text: redDragon('DRIVE FOLDER SEARCH', ['Usage: .drivefolder <public Google Drive folder URL>'], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const folderUrl = validateDriveFolderUrl(suppliedUrl);
      const page = await fetchDrivePage(folderUrl.href);
      const entries = extractEntries(page, folderUrl);
      if (!entries.length) {
        await socket.sendMessage(from, {
          text: redDragon('DRIVE FOLDER SEARCH', ['No file or subfolder links were found. The folder may be private or its page format may have changed.'], footer)
        }, { quoted: msg });
        return;
      }

      const shownEntries = entries.slice(0, MAX_OUTPUT_ITEMS);
      const lines = shownEntries.flatMap((entry, index) => index ? ['', entry] : [entry]);
      if (entries.length > shownEntries.length) {
        lines.push('', `Showing ${shownEntries.length} of ${entries.length} links to keep the reply manageable.`);
      }
      await socket.sendMessage(from, {
        text: redDragon('DRIVE FOLDER LINKS', lines, footer)
      }, { quoted: msg });
    } catch (error) {
      const message = error?.message || 'The folder could not be read.';
      await socket.sendMessage(from, {
        text: redDragon('DRIVE FOLDER ERROR', [message], footer)
      }, { quoted: msg });
    }
  }
};
