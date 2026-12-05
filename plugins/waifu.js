'use strict';

const axios = require('axios');

const API_URL = 'https://api-abztech.apps.mistral.run/images/anime';
const TIMEOUT = 30000;
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

function findImageUrl(value, depth = 0) {
  if (!value || depth > 7) return null;
  if (typeof value === 'string') {
    const candidate = value.trim();
    return /^https?:\/\//i.test(candidate) ? candidate : null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findImageUrl(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (typeof value !== 'object') return null;

  const preferredKeys = ['url', 'image', 'imageUrl', 'image_url', 'waifu', 'src', 'link'];
  for (const key of preferredKeys) {
    if (value[key]) {
      const found = findImageUrl(value[key], depth + 1);
      if (found) return found;
    }
  }
  for (const child of Object.values(value)) {
    const found = findImageUrl(child, depth + 1);
    if (found) return found;
  }
  return null;
}

async function getWaifuImage() {
  const response = await axios.get(API_URL, {
    params: { type: 'waifu' },
    responseType: 'arraybuffer',
    timeout: TIMEOUT,
    maxContentLength: MAX_IMAGE_BYTES,
    maxBodyLength: MAX_IMAGE_BYTES,
    validateStatus: () => true,
    headers: { Accept: 'image/*, application/json', 'User-Agent': 'RedDragon-WhatsApp-Bot/1.0' }
  });

  const contentType = String(response.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
  const body = Buffer.from(response.data || []);

  if (response.status >= 400) {
    let detail = '';
    try {
      const data = JSON.parse(body.toString('utf8'));
      detail = data.message || data.error || '';
    } catch (_) {}
    throw new Error(detail || `Waifu API returned HTTP ${response.status}.`);
  }

  if (contentType.startsWith('image/')) {
    if (!body.length) throw new Error('Waifu API returned an empty image.');
    return { image: body };
  }

  let data;
  try {
    data = JSON.parse(body.toString('utf8'));
  } catch (_) {
    const possibleUrl = body.toString('utf8').trim();
    if (/^https?:\/\//i.test(possibleUrl)) data = { url: possibleUrl };
    else throw new Error('Waifu API returned an unsupported response.');
  }

  if (data?.success === false || data?.status === false) {
    throw new Error(data.message || data.error || 'Waifu provider rejected the request.');
  }

  const imageUrl = findImageUrl(data);
  if (imageUrl) {
    const imageResponse = await axios.get(imageUrl, {
      responseType: 'arraybuffer',
      timeout: TIMEOUT,
      maxContentLength: MAX_IMAGE_BYTES,
      maxBodyLength: MAX_IMAGE_BYTES,
      validateStatus: () => true,
      headers: { Accept: 'image/*', 'User-Agent': 'Mozilla/5.0' }
    });
    const mime = String(imageResponse.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
    const image = Buffer.from(imageResponse.data || []);
    if (imageResponse.status >= 400 || !mime.startsWith('image/') || !image.length) {
      throw new Error('The API image link could not be downloaded.');
    }
    return { image };
  }

  const encoded = data?.base64 || data?.image_base64 || data?.data?.base64;
  if (typeof encoded === 'string' && encoded.trim()) {
    const clean = encoded.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '');
    const image = Buffer.from(clean, 'base64');
    if (image.length && image.length <= MAX_IMAGE_BYTES) return { image };
  }

  throw new Error('Waifu API returned no usable image.');
}

module.exports = {
  commands: ['waifu', 'anime2'],
  async run(ctx) {
    const { socket, from, msg, footer, command } = ctx;
    await socket.sendMessage(from, { react: { text: '🌸', key: msg.key } });
    try {
      const result = await getWaifuImage();
      await socket.sendMessage(from, {
        image: result.image,
        caption: [command === 'anime2' ? '🌸 *ANIME IMAGE*' : '🌸 *RANDOM WAIFU*', 'Powered by ABZTECH Anime API', footer].filter(Boolean).join('\n\n')
      }, { quoted: msg });
    } catch (error) {
      console.error('[WAIFU] Request failed:', error.message);
      await socket.sendMessage(from, {
        text: '❌ Could not fetch a waifu image right now. Please try again shortly.'
      }, { quoted: msg });
    }
  }
};
