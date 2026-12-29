'use strict';

const axios = require('axios');
const { sticker } = require('../../lib/sticker');
const { redDragon } = require('../../lib/response-style');

const REMOVE_BG_API_URL = 'https://btch.us.kg/removebg';
const MAX_RESPONSE_BYTES = 20 * 1024 * 1024;
const API_TIMEOUT_MS = 30_000;

function parsePublicImageUrl(value) {
  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase();
    const hasImageExtension = /\.(?:jpe?g|png)$/i.test(url.pathname);

    // Accept only public-looking HTTPS image URLs; never send credentials, local
    // hostnames, or literal IP addresses to the third-party processing service.
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      !hostname.includes('.') ||
      hostname === 'localhost' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') ||
      /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname) ||
      hostname.includes(':') ||
      !hasImageExtension
    ) return null;

    return url.toString();
  } catch {
    return null;
  }
}

async function requestBackgroundRemoval(imageUrl) {
  const result = await axios.get(REMOVE_BG_API_URL, {
    params: { url: imageUrl },
    timeout: API_TIMEOUT_MS,
    maxRedirects: 0,
    maxContentLength: 512 * 1024,
    headers: { Accept: 'application/json' }
  });

  const processedUrl = result.data?.result?.urls;
  if (typeof processedUrl !== 'string') {
    throw new Error('The image service returned an unexpected response.');
  }

  let outputUrl;
  try {
    outputUrl = new URL(processedUrl);
  } catch {
    throw new Error('The image service returned an invalid image URL.');
  }
  if (outputUrl.protocol !== 'https:' || outputUrl.username || outputUrl.password) {
    throw new Error('The image service returned an unsupported image URL.');
  }

  const imageResponse = await axios.get(outputUrl.toString(), {
    responseType: 'arraybuffer',
    timeout: API_TIMEOUT_MS,
    maxRedirects: 0,
    maxContentLength: MAX_RESPONSE_BYTES,
    maxBodyLength: MAX_RESPONSE_BYTES,
    headers: { Accept: 'image/*' }
  });
  const mimeType = String(imageResponse.headers?.['content-type'] || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  const image = Buffer.from(imageResponse.data || []);
  if (!mimeType.startsWith('image/') || !image.length || image.length > MAX_RESPONSE_BYTES) {
    throw new Error('The image service did not return a valid image.');
  }
  return image;
}

module.exports = {
  commands: ['removebg', 'sremovebg'],

  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const text = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
    const imageUrl = parsePublicImageUrl(text);

    if (!imageUrl) {
      await socket.sendMessage(from, {
        text: redDragon('REMOVE BACKGROUND', [
          'Provide a public HTTPS image URL ending in .jpg, .jpeg, or .png.',
          'Replying directly to an image is not supported by this port.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const image = await requestBackgroundRemoval(imageUrl);
      const stickerBuffer = await sticker(image, null, 'Red Mini', 'Red Dragon');
      await socket.sendMessage(from, { image, caption: 'Background removed.' }, { quoted: msg });
      await socket.sendMessage(from, { sticker: stickerBuffer }, { quoted: msg });
    } catch (error) {
      console.error('[REMOVE BACKGROUND] Failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('REMOVE BACKGROUND FAILED', [
          error.message || 'The image or processing service is unavailable.',
          'Please try another public HTTPS image URL later.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
