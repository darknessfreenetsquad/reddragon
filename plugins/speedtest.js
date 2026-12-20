'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['speedtest', 'testspeed'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    await socket.sendMessage(from, { text: redDragon('INTERNET SPEED TEST', ['Testing download and upload speed. Please wait...'], footer) }, { quoted: msg });
    try {
      const downloadBytes = 5 * 1024 * 1024;
      const startedDownload = Date.now();
      const download = await axios.get('https://speed.cloudflare.com/__down', {
        params: { bytes: downloadBytes, cache: Date.now() },
        timeout: 45000,
        responseType: 'arraybuffer',
        maxContentLength: downloadBytes + 1024
      });
      const received = Buffer.byteLength(download.data);
      const downloadSeconds = Math.max((Date.now() - startedDownload) / 1000, 0.001);
      const downloadMbps = received * 8 / downloadSeconds / 1000000;

      const uploadBytes = Buffer.alloc(512 * 1024);
      const startedUpload = Date.now();
      await axios.post('https://speed.cloudflare.com/__up', uploadBytes, {
        timeout: 45000,
        headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': uploadBytes.length },
        maxBodyLength: uploadBytes.length
      });
      const uploadSeconds = Math.max((Date.now() - startedUpload) / 1000, 0.001);
      const uploadMbps = uploadBytes.length * 8 / uploadSeconds / 1000000;
      await socket.sendMessage(from, {
        text: redDragon('INTERNET SPEED TEST', [
          'Download: ' + downloadMbps.toFixed(2) + ' Mbps',
          'Upload: ' + uploadMbps.toFixed(2) + ' Mbps',
          'Download sample: ' + (received / 1024 / 1024).toFixed(2) + ' MB',
          'Results are approximate and depend on your server connection.'
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('INTERNET SPEED TEST', ['The speed test failed.', error.code || error.message || 'Network error', 'No API key or extra configuration is required.'], footer)
      }, { quoted: msg });
    }
  }
};
