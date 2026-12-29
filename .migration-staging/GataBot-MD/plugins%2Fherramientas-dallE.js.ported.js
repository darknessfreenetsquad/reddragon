'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

const API_URL = 'https://eliasar-yt-api.vercel.app/api/ai/text2img';
const MAX_PROMPT_LENGTH = 1000;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

function hasImageSignature(buffer) {
  if (buffer.length < 12) return false;
  const png = buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const jpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const gif = buffer.subarray(0, 3).toString('ascii') === 'GIF';
  const webp = buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  return png || jpeg || gif || webp;
}

module.exports = {
  commands: ['dalle', 'dall-e'],
  async run(ctx) {
    const { socket, from, msg, args, prefix, footer } = ctx;
    const prompt = args.join(' ').trim();

    if (!prompt) {
      await socket.sendMessage(from, {
        text: redDragon('AI IMAGE GENERATOR', [
          'Enter a prompt to create an image.',
          `Example: ${prefix}dalle kittens crying`,
          `Example: ${prefix}dall-e A purple and blue cat on Jupiter, in a minimalist cosmic scene.`
        ], footer)
      }, { quoted: msg });
      return;
    }

    if (prompt.length > MAX_PROMPT_LENGTH) {
      await socket.sendMessage(from, {
        text: redDragon('AI IMAGE GENERATOR', [`Prompts must be ${MAX_PROMPT_LENGTH} characters or fewer.`], footer)
      }, { quoted: msg });
      return;
    }

    if (msg?.key) await socket.sendMessage(from, { react: { text: '⏳', key: msg.key } });
    await socket.sendMessage(from, {
      text: redDragon('AI IMAGE GENERATOR', ['Generating your image. Please wait.'], footer)
    }, { quoted: msg });

    try {
      const response = await axios.get(API_URL, {
        params: { prompt },
        responseType: 'arraybuffer',
        timeout: 60000,
        maxContentLength: MAX_IMAGE_BYTES,
        maxBodyLength: MAX_IMAGE_BYTES,
        validateStatus: status => status >= 200 && status < 300
      });

      const image = Buffer.from(response.data || []);
      if (!image.length) throw new Error('The image service returned an empty response.');
      if (image.length > MAX_IMAGE_BYTES) throw new Error('The generated image exceeds the 20 MB size limit.');

      const contentType = String(response.headers?.['content-type'] || '').toLowerCase();
      if (contentType.includes('text/html') || contentType.includes('application/json') || !hasImageSignature(image)) {
        throw new Error('The image service did not return a valid image.');
      }

      await socket.sendMessage(from, { image, caption: redDragon('IMAGE READY', ['Generated from your prompt.'], footer) }, { quoted: msg });
      if (msg?.key) await socket.sendMessage(from, { react: { text: '✅', key: msg.key } });
    } catch (error) {
      console.error('[DALLE] Image generation failed:', error.message);
      if (msg?.key) await socket.sendMessage(from, { react: { text: '❌', key: msg.key } });
      await socket.sendMessage(from, {
        text: redDragon('IMAGE GENERATION FAILED', ['The image could not be generated. Please try again later.'], footer)
      }, { quoted: msg });
    }
  }
};
