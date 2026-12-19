'use strict';

const axios = require('axios');
const { redDragon, cleanFileName } = require('../lib/response-style');

const UPLOAD_ENDPOINT = 'https://sam-cdn.zone.id/upload';

function getQuotedMedia(msg) {
  const quoted = msg?.quoted;
  if (!quoted) return null;
  const media = quoted.msg || quoted;
  return { quoted, mime: media.mimetype || '' };
}

module.exports = {
  commands: ['tourl', 'upload', 'geturl', 'uguu'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const mediaInfo = getQuotedMedia(msg);

    if (!mediaInfo?.mime || !mediaInfo.quoted?.download) {
      await socket.sendMessage(from, {
        text: redDragon('TO URL ERROR', [
          'Reply to an image, video, audio, or document.',
          'Example: .tourl'
        ], footer)
      }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, {
      text: redDragon('TO URL', ['Uploading media, please wait...'], footer)
    }, { quoted: msg });

    try {
      const buffer = await mediaInfo.quoted.download();
      if (!buffer || !buffer.length) throw new Error('Failed to download quoted media.');

      const response = await axios.post(UPLOAD_ENDPOINT, buffer, {
        headers: { 'Content-Type': 'application/octet-stream' },
        maxContentLength: Infinity,
        maxBodyLength: Infinity,
        timeout: 120000
      });

      if (!response.data?.success) {
        throw new Error(response.data?.error || response.data?.message || 'Upload failed.');
      }

      const upload = response.data.upload;
      const uploadUrl = typeof upload === 'string' ? upload : upload?.url;
      if (!uploadUrl) throw new Error('Upload succeeded but no URL was returned.');

      const fileSizeKB = (buffer.length / 1024).toFixed(2);
      const fileSizeMB = (buffer.length / (1024 * 1024)).toFixed(2);
      const mediaType = mediaInfo.mime.split('/')[0].toUpperCase();

      await socket.sendMessage(from, {
        text: redDragon('UPLOAD SUCCESSFUL', [
          'Type: ' + mediaType,
          'Size: ' + fileSizeKB + ' KB (' + fileSizeMB + ' MB)',
          'URL: ' + uploadUrl,
          'Uploaded successfully.'
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[TOURL] Upload error:', error.response?.data || error.message);
      const detail = error.response?.data?.message || error.response?.data?.error || error.message || 'Unknown error.';
      await socket.sendMessage(from, {
        text: redDragon('UPLOAD FAILED', [detail, 'Please try again.'], footer)
      }, { quoted: msg });
    }
  }
};
