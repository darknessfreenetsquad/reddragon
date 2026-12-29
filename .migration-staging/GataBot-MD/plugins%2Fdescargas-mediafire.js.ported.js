'use strict';

const axios = require('axios');
const { redDragon, cleanFileName } = require('../lib/response-style');

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const API_URL = 'https://api.delirius.store/download/mediafire';

function getMediaFireDownload(data) {
  const result = data?.data || data?.result || data;
  if (!result || typeof result !== 'object') return null;

  const url = result.url || result.link || result.download || result.dl || result.download_url;
  if (typeof url !== 'string') return null;

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) return null;

  return {
    url: parsed.toString(),
    title: result.title || result.filename || result.name || 'mediafire-file',
    size: result.size || result.filesize || 'Unknown',
    mime: result.mime || result.mimetype || 'application/octet-stream'
  };
}

function validMediaFireUrl(value) {
  try {
    const parsed = new URL(value);
    return ['http:', 'https:'].includes(parsed.protocol) &&
      ['mediafire.com', 'www.mediafire.com'].includes(parsed.hostname.toLowerCase()) &&
      !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

function cleanDisplayText(value, fallback, maxLength = 100) {
  const text = String(value || fallback).replace(/[\r\n\t]+/g, ' ').trim();
  return (text || fallback).slice(0, maxLength);
}

module.exports = {
  commands: ['mediafire', 'mediafiredl', 'dlmediafire'],

  async run(ctx) {
    const { socket, from, msg, args, prefix = '.', footer } = ctx;
    const sourceUrl = args?.[0];

    if (!sourceUrl) {
      await socket.sendMessage(from, {
        text: redDragon('MEDIAFIRE DOWNLOADER', [
          `Usage: ${prefix}mediafire <MediaFire URL>`,
          `Example: ${prefix}mediafire https://www.mediafire.com/file/example/file.zip`
        ], footer)
      }, { quoted: msg });
      return;
    }

    if (!validMediaFireUrl(sourceUrl)) {
      await socket.sendMessage(from, {
        text: redDragon('INVALID MEDIAFIRE URL', [
          'Provide an HTTP or HTTPS link hosted on mediafire.com.',
          `Example: ${prefix}mediafire https://www.mediafire.com/file/example/file.zip`
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      await socket.sendMessage(from, { react: { text: '📥', key: msg.key } });

      const { data } = await axios.get(API_URL, {
        params: { url: sourceUrl },
        timeout: 30000,
        maxRedirects: 3,
        maxContentLength: 2 * 1024 * 1024
      });

      const file = getMediaFireDownload(data);
      if (!file) throw new Error('The MediaFire service did not return a valid download link.');

      const response = await axios.get(file.url, {
        responseType: 'arraybuffer',
        timeout: 60000,
        maxRedirects: 3,
        maxContentLength: MAX_FILE_BYTES,
        maxBodyLength: MAX_FILE_BYTES
      });

      const buffer = Buffer.from(response.data || []);
      if (!buffer.length) throw new Error('The download was empty.');
      if (buffer.length > MAX_FILE_BYTES) throw new Error('The file exceeds the 50 MB download limit.');

      const responseMime = String(response.headers?.['content-type'] || '')
        .split(';')[0].trim().toLowerCase();
      if (responseMime.includes('text/html') || responseMime.includes('application/json')) {
        throw new Error('The provider returned an error page instead of a file.');
      }

      const mimeType = cleanDisplayText(file.mime, 'application/octet-stream', 120).toLowerCase();
      const mime = mimeType.includes('/') && !/[\s<>"']/.test(mimeType)
        ? mimeType
        : 'application/octet-stream';
      const fileName = cleanFileName(cleanDisplayText(file.title, 'mediafire-file', 120), 'mediafire-file');
      const caption = redDragon('MEDIAFIRE DOWNLOAD COMPLETE', [
        `File: ${cleanDisplayText(file.title, fileName, 120)}`,
        `Reported size: ${cleanDisplayText(file.size, 'Unknown', 80)}`,
        `Type: ${mime}`
      ], footer);

      await socket.sendMessage(from, {
        document: buffer,
        mimetype: mime,
        fileName,
        caption
      }, { quoted: msg });
      await socket.sendMessage(from, { react: { text: '✅', key: msg.key } });
    } catch (error) {
      console.error('MediaFire downloader error:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('MEDIAFIRE DOWNLOAD FAILED', [
          cleanDisplayText(error.message, 'The download service is unavailable.', 240),
          `Command: ${prefix}mediafire`
        ], footer)
      }, { quoted: msg });
      await socket.sendMessage(from, { react: { text: '❌', key: msg.key } });
    }
  }
};
