'use strict';

const { redDragon } = require('../../lib/response-style');

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const ALLOWED_MEGA_HOSTS = new Set(['mega.nz', 'www.mega.nz', 'mega.co.nz', 'www.mega.co.nz']);
const MIME_BY_EXTENSION = {
  '7z': 'application/x-7z-compressed',
  avi: 'video/x-msvideo',
  csv: 'text/csv',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  gif: 'image/gif',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  json: 'application/json',
  m4a: 'audio/mp4',
  mkv: 'video/x-matroska',
  mov: 'video/quicktime',
  mp3: 'audio/mpeg',
  mp4: 'video/mp4',
  pdf: 'application/pdf',
  png: 'image/png',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  rar: 'application/vnd.rar',
  txt: 'text/plain',
  wav: 'audio/wav',
  webm: 'video/webm',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  zip: 'application/zip'
};

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return 'Unknown size';
  if (bytes === 0) return '0 Bytes';
  const units = ['Bytes', 'KB', 'MB', 'GB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${parseFloat((bytes / (1024 ** index)).toFixed(2))} ${units[index]}`;
}

function cleanFileName(value) {
  const name = String(value || 'mega-download.bin')
    .replace(/[\\/:*?"<>|\u0000-\u001f\r\n]/g, '_')
    .trim()
    .slice(0, 180);
  return name || 'mega-download.bin';
}

function getMimeType(fileName) {
  const extension = String(fileName).split('.').pop().toLowerCase();
  return MIME_BY_EXTENSION[extension] || 'application/octet-stream';
}

function validateMegaUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Provide a valid MEGA file link.');
  }
  if (url.protocol !== 'https:' || !ALLOWED_MEGA_HOSTS.has(url.hostname.toLowerCase()) || url.username || url.password) {
    throw new Error('Only secure links hosted on mega.nz or mega.co.nz are supported.');
  }
  if (!/^\/(?:file|folder)\//i.test(url.pathname)) {
    throw new Error('Provide a MEGA file or folder link.');
  }
  return url.toString();
}

module.exports = {
  commands: ['mega'],

  async run(ctx) {
    const { socket, from, msg, args, prefix, footer } = ctx;
    const input = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
    if (!input) {
      await socket.sendMessage(from, {
        text: redDragon('MEGA DOWNLOADER', [`Usage: ${prefix || '.'}mega <MEGA link>`], footer)
      }, { quoted: msg });
      return;
    }

    let link;
    try {
      link = validateMegaUrl(input);
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('INVALID MEGA LINK', [error.message], footer)
      }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, { react: { text: '📥', key: msg.key } });

    try {
      // Load lazily so an undeclared optional dependency cannot prevent the plugin loader from starting.
      let File;
      try {
        ({ File } = require('megajs'));
      } catch {
        throw new Error('The megajs package is not installed.');
      }
      if (!File || typeof File.fromURL !== 'function') {
        throw new Error('The installed megajs package does not expose File.fromURL.');
      }

      const file = File.fromURL(link);
      await file.loadAttributes();
      if (file.directory) throw new Error('Folder downloads are not supported; provide a direct file link.');
      if (!Number.isFinite(file.size) || file.size < 0) throw new Error('MEGA returned invalid file-size metadata.');
      if (file.size > MAX_FILE_BYTES) throw new Error('This file exceeds the 50 MB download limit.');

      const fileName = cleanFileName(file.name);
      const mimeType = getMimeType(fileName);
      const data = await file.downloadBuffer();
      const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data || []);
      if (!buffer.length) throw new Error('MEGA returned an empty file.');
      if (buffer.length > MAX_FILE_BYTES) throw new Error('The downloaded file exceeds the 50 MB limit.');

      const caption = redDragon('MEGA DOWNLOAD', [
        `Name: ${fileName}`,
        `Size: ${formatBytes(buffer.length)}`,
        `Type: ${mimeType}`
      ], footer);
      await socket.sendMessage(from, {
        document: buffer,
        mimetype: mimeType,
        fileName,
        caption
      }, { quoted: msg });
    } catch (error) {
      const detail = error.message === 'The megajs package is not installed.'
        ? 'MEGA downloads are unavailable because the megajs dependency is not installed.'
        : error.message === 'The installed megajs package does not expose File.fromURL.'
          ? 'The installed MEGA library is incompatible with this plugin.'
          : error.message;
      await socket.sendMessage(from, {
        text: redDragon('MEGA DOWNLOAD FAILED', [detail || 'The file could not be downloaded.'], footer)
      }, { quoted: msg });
    }
  }
};
