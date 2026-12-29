'use strict';

const axios = require('axios');
const { redDragon, cleanFileName } = require('../lib/response-style');

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const DRIVE_API_URL = 'https://drive.google.com/uc';
const GOOGLE_DOWNLOAD_HEADERS = {
  'accept-encoding': 'gzip, deflate, br',
  'content-length': '0',
  'content-type': 'application/x-www-form-urlencoded;charset=UTF-8',
  origin: 'https://drive.google.com',
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/65.0.3325.181 Safari/537.36',
  'x-drive-first-party': 'DriveWebUi',
  'x-json-requested': 'true'
};

function isGoogleDownloadHost(hostname) {
  const host = String(hostname || '').toLowerCase();
  return host === 'google.com' || host.endsWith('.google.com') ||
    host === 'googleusercontent.com' || host.endsWith('.googleusercontent.com');
}

function extractDriveFileId(input) {
  let parsed;
  try {
    parsed = new URL(input);
  } catch {
    throw new Error('Enter a valid Google Drive file link.');
  }

  if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'drive.google.com' ||
      parsed.username || parsed.password || (parsed.port && parsed.port !== '443')) {
    throw new Error('Only secure drive.google.com file links are supported.');
  }

  const queryId = parsed.searchParams.get('id');
  const pathMatch = parsed.pathname.match(/\/d\/([a-zA-Z0-9_-]+)(?:\/|$)/);
  const id = queryId || pathMatch?.[1];
  if (!id || !/^[a-zA-Z0-9_-]{1,200}$/.test(id)) {
    throw new Error('The link does not contain a valid Google Drive file ID.');
  }
  return id;
}

function formatBytes(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value < 0) return 'Unknown size';
  if (value === 0) return '0 Bytes';
  const units = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  return `${(value / (1024 ** index)).toFixed(index === 0 ? 0 : 2)} ${units[index]}`;
}

async function getDriveDownloadInfo(fileId) {
  const response = await axios.post(DRIVE_API_URL, null, {
    params: { id: fileId, authuser: 0, export: 'download' },
    headers: GOOGLE_DOWNLOAD_HEADERS,
    timeout: 20000,
    maxContentLength: 2 * 1024 * 1024,
    maxBodyLength: 2 * 1024 * 1024,
    responseType: 'text',
    transformResponse: [data => data]
  });

  const responseText = String(response.data || '').replace(/^\)\]\}'\s*/, '');
  let result;
  try {
    result = JSON.parse(responseText);
  } catch {
    throw new Error('Google Drive did not return a valid download response.');
  }

  const { fileName, sizeBytes, downloadUrl } = result || {};
  if (!downloadUrl || typeof downloadUrl !== 'string') {
    throw new Error('The file is unavailable, private, or has exceeded its download limit.');
  }

  let download;
  try {
    download = new URL(downloadUrl);
  } catch {
    throw new Error('Google Drive returned an invalid download link.');
  }
  if (download.protocol !== 'https:' || !isGoogleDownloadHost(download.hostname)) {
    throw new Error('Google Drive returned an unsupported download host.');
  }

  const declaredSize = Number(sizeBytes);
  if (Number.isFinite(declaredSize) && declaredSize > MAX_FILE_BYTES) {
    const error = new Error(`This file exceeds the ${formatBytes(MAX_FILE_BYTES)} limit.`);
    error.code = 'FILE_TOO_LARGE';
    throw error;
  }

  const fileResponse = await axios.get(download.toString(), {
    timeout: 60000,
    responseType: 'arraybuffer',
    maxContentLength: MAX_FILE_BYTES,
    maxBodyLength: MAX_FILE_BYTES,
    maxRedirects: 5,
    beforeRedirect(options) {
      if (options.protocol !== 'https:' || !isGoogleDownloadHost(options.hostname)) {
        throw new Error('Blocked a redirect to a non-Google download host.');
      }
    }
  });

  const buffer = Buffer.from(fileResponse.data || []);
  if (!buffer.length) throw new Error('Google Drive returned an empty file.');
  if (buffer.length > MAX_FILE_BYTES) {
    const error = new Error(`This file exceeds the ${formatBytes(MAX_FILE_BYTES)} limit.`);
    error.code = 'FILE_TOO_LARGE';
    throw error;
  }

  const mimetype = String(fileResponse.headers['content-type'] || 'application/octet-stream')
    .split(';')[0].trim().toLowerCase();
  if (mimetype.includes('text/html') || mimetype.includes('application/json')) {
    throw new Error('Google Drive returned an error page instead of a file.');
  }

  return {
    buffer,
    fileName: cleanFileName(fileName, 'google-drive-file'),
    sizeBytes: buffer.length,
    mimetype
  };
}

module.exports = {
  commands: ['drive', 'drivedl', 'dldrive', 'gdrive'],
  async run(ctx) {
    const { socket, from, msg, args, prefix = '.', footer } = ctx;
    const input = args?.[0];
    if (!input) {
      await socket.sendMessage(from, {
        text: redDragon('GOOGLE DRIVE DOWNLOAD', [`Usage: ${prefix}drive <Google Drive file URL>`], footer)
      }, { quoted: msg });
      return;
    }

    let fileId;
    try {
      fileId = extractDriveFileId(input);
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('INVALID GOOGLE DRIVE LINK', [error.message], footer)
      }, { quoted: msg });
      return;
    }

    try {
      await socket.sendMessage(from, { react: { text: '📥', key: msg.key } });
      const file = await getDriveDownloadInfo(fileId);
      const caption = redDragon('GOOGLE DRIVE DOWNLOAD', [
        file.fileName,
        `Size: ${formatBytes(file.sizeBytes)}`,
        `Type: ${file.mimetype}`
      ], footer);

      await socket.sendMessage(from, {
        document: file.buffer,
        fileName: file.fileName,
        mimetype: file.mimetype,
        caption
      }, { quoted: msg });
    } catch (error) {
      console.error('Google Drive download failed:', error.message);
      const message = error.code === 'FILE_TOO_LARGE'
        ? error.message
        : 'The download failed. Confirm the file is publicly accessible and try again.';
      await socket.sendMessage(from, {
        text: redDragon('DOWNLOAD FAILED', [message], footer)
      }, { quoted: msg });
    }
  }
};
