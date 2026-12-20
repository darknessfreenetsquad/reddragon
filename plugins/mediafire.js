'use strict';

const axios = require('axios');
const { redDragon, cleanFileName } = require('../lib/response-style');

const MAX_BYTES = 100 * 1024 * 1024;

module.exports = {
  commands: ['mediafire', 'mediafiredl', 'dlmediafire'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const url = args[0];
    if (!url || !/^https?:\/\/(?:www\.)?mediafire\.com\//i.test(url)) {
      await socket.sendMessage(from, { text: redDragon('MEDIAFIRE DOWNLOADER', [
        'Usage: .mediafire <url>',
        'Provide a valid MediaFire file link.'
      ], footer) }, { quoted: msg });
      return;
    }
    try {
      const { data } = await axios.get('https://api.delirius.store/download/mediafire', {
        params: { url }, timeout: 30000,
        headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' }
      });
      const result = data?.data || data?.result || data;
      const fileUrl = result?.url || result?.link || result?.download || result?.dl || result?.download_url;
      if (!fileUrl || !/^https?:\/\//i.test(fileUrl)) throw new Error('The provider did not return a download link.');
      const response = await axios.get(fileUrl, {
        responseType: 'arraybuffer', timeout: 60000,
        maxContentLength: MAX_BYTES, maxBodyLength: MAX_BYTES,
        maxRedirects: 5, headers: { 'User-Agent': 'Mozilla/5.0' }
      });
      const buffer = Buffer.from(response.data || []);
      const mime = String(response.headers?.['content-type'] || result?.mime || 'application/octet-stream').split(';')[0];
      if (!buffer.length || buffer.length > MAX_BYTES || /text\/html|application\/json/i.test(mime)) {
        throw new Error('The download returned an invalid file or exceeded the 100 MB limit.');
      }
      const rawName = result?.filename || result?.name || result?.title || 'mediafire-file';
      const fileName = cleanFileName(rawName);
      await socket.sendMessage(from, {
        document: buffer, mimetype: mime, fileName,
        caption: redDragon('MEDIAFIRE DOWNLOAD', [
          'File: ' + fileName,
          'Size: ' + (buffer.length / (1024 * 1024)).toFixed(2) + ' MB'
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('MEDIAFIRE ERROR', [error.message || 'MediaFire download failed.'], footer) }, { quoted: msg });
    }
  }
};