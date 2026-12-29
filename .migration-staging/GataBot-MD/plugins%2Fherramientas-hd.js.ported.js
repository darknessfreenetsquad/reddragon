'use strict';

const axios = require('axios');
const FormData = require('form-data');
const { redDragon } = require('../../lib/response-style');
const { readMedia } = require('../../plugins/converter');

const ENDPOINT = 'https://inferenceengine.vyro.ai/enhance';
const MAX_INPUT_BYTES = 12 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 20 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 60000;

function isJpegOrPng(buffer) {
  return (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) ||
    (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])));
}

async function enhanceImage(image) {
  const form = new FormData();
  form.append('image', image, {
    filename: 'image-to-enhance.jpg',
    contentType: 'image/jpeg'
  });
  form.append('model_version', '1');

  const response = await axios.post(ENDPOINT, form, {
    headers: {
      ...form.getHeaders(),
      Accept: 'image/*',
      'User-Agent': 'okhttp/4.9.3'
    },
    responseType: 'arraybuffer',
    timeout: REQUEST_TIMEOUT_MS,
    maxBodyLength: MAX_INPUT_BYTES + 1024 * 1024,
    maxContentLength: MAX_OUTPUT_BYTES,
    validateStatus: () => true
  });

  const result = Buffer.from(response.data || []);
  if (response.status < 200 || response.status >= 300 || !isJpegOrPng(result)) {
    throw new Error('The image enhancement service did not return a valid image. Please try again later.');
  }
  if (result.length > MAX_OUTPUT_BYTES) {
    throw new Error('The processed image is larger than the allowed 20 MB limit.');
  }
  return result;
}

module.exports = {
  commands: ['remini', 'hd', 'enhance'],
  async run(ctx) {
    const { socket, from, msg, prefix = '.', footer } = ctx;

    try {
      const media = await readMedia(msg);
      if (!/^image\/(?:jpe?g|png)$/i.test(media.mime)) {
        throw new Error('Only JPEG and PNG images are supported. Reply to an image with this command.');
      }
      if (!media.buffer.length || media.buffer.length > MAX_INPUT_BYTES) {
        throw new Error('The image must be non-empty and no larger than 12 MB.');
      }

      if (msg?.key) await socket.sendMessage(from, { react: { text: '✨', key: msg.key } });
      await socket.sendMessage(from, {
        text: redDragon('IMAGE ENHANCEMENT', ['Enhancing image quality…', 'The image will be processed by an external service.'], footer)
      }, { quoted: msg });

      const output = await enhanceImage(media.buffer);
      await socket.sendMessage(from, {
        image: output,
        mimetype: 'image/jpeg',
        caption: redDragon('IMAGE ENHANCED', ['Your processed image is ready.'], footer)
      }, { quoted: msg });
    } catch (error) {
      const message = error?.message || '';
      const detail = /Only JPEG|non-empty|no larger|Reply to an image|Reply to media/i.test(message)
        ? message
        : 'The image could not be enhanced. Please try again later.';
      await socket.sendMessage(from, {
        text: redDragon('IMAGE ENHANCEMENT FAILED', [detail, `Usage: ${prefix}remini (reply to a JPEG or PNG image)`], footer)
      }, { quoted: msg });
    }
  }
};
