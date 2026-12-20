'use strict';

const axios = require('axios');
const FormData = require('form-data');
const { readMedia } = require('./converter');
const { redDragon } = require('../lib/response-style');

async function enhance(buffer) {
  const form = new FormData();
  form.append('image', buffer, { filename: 'reddragon-image.jpg', contentType: 'image/jpeg' });
  form.append('model_version', '1');
  const response = await axios.post('https://inferenceengine.vyro.ai/enhance.vyro', form, {
    headers: { ...form.getHeaders(), 'User-Agent': 'okhttp/4.9.3', 'Accept-Encoding': 'gzip' },
    responseType: 'arraybuffer',
    timeout: 90000,
    maxBodyLength: 25 * 1024 * 1024,
    maxContentLength: 25 * 1024 * 1024,
    validateStatus: status => status >= 200 && status < 300
  });
  const output = Buffer.from(response.data);
  if (!output.length || output.length < 100 || !['image/jpeg','image/png','application/octet-stream'].includes(String(response.headers['content-type'] || '').split(';')[0])) {
    throw new Error('The image enhancement provider returned an invalid image.');
  }
  return output;
}

module.exports = {
  commands: ['hd','remini','enhance'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    try {
      const media = await readMedia(msg);
      if (!media.mime.startsWith('image/')) throw new Error('Reply to an image with .hd. Only images are supported.');
      if (media.buffer.length > 15 * 1024 * 1024) throw new Error('Image is too large. Maximum size is 15 MB.');
      await socket.sendMessage(from, { text: redDragon('IMAGE ENHANCEMENT', ['Enhancing image. Please wait...'], footer) }, { quoted: msg });
      const output = await enhance(media.buffer);
      await socket.sendMessage(from, { image: output, caption: redDragon('HD IMAGE', ['Image enhancement completed.'], footer) }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('HD ERROR', [error.message || 'The enhancement service is unavailable. Try again later.'], footer) }, { quoted: msg });
    }
  }
};
