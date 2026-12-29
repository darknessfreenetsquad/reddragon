'use strict';

const axios = require('axios');
const converter = require('./converter');
const { redDragon } = require('../lib/response-style');

async function shortenUrl(url) {
  try {
    const { data } = await axios.get('https://tinyurl.com/api-create.php', {
      params: { url },
      timeout: 15000,
      responseType: 'text'
    });
    const shortened = String(data || '').trim();
    return /^https:\/\/tinyurl\.com\/[A-Za-z0-9]+$/i.test(shortened)
      ? shortened
      : url;
  } catch {
    // Keep the original public URL if the optional shortener is unavailable.
    return url;
  }
}

module.exports = {
  // tourl and upload are already registered by plugins/converter.js.
  commands: ['tourl2', 'upload2'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx || {};
    if (!socket || !from || !msg) return;

    try {
      const media = await converter.readMedia(msg);
      const url = await converter.uploadToUrl(media);
      const resultUrl = await shortenUrl(url);
      const lines = [resultUrl];
      if (resultUrl !== url) {
        lines.push('Shortened with TinyURL.');
      } else {
        lines.push('The original public media URL is shown; link shortening was unavailable.');
      }
      await socket.sendMessage(from, {
        text: redDragon('MEDIA URL', lines, footer)
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('MEDIA URL ERROR', [error?.message || 'Could not upload the media.'], footer)
      }, { quoted: msg });
    }
  }
};
