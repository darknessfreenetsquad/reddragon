'use strict';

const axios = require('axios');
const dfsApi = require('../lib/dfs-api');

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

async function getWaifuImage() {
  const { data } = await dfsApi.get('/api/v1/bot/waifu');
  if (typeof data.imageData === 'string') {
    const match = data.imageData.match(/^data:(image\/[a-z0-9.+-]+);base64,([\s\S]+)$/i);
    if (!match) throw new Error('DFS API returned invalid image data.');
    const image = Buffer.from(match[2], 'base64');
    if (!image.length || image.length > MAX_IMAGE_BYTES) throw new Error('DFS API image is empty or too large.');
    return { image, mime: match[1] };
  }
  const imageUrl = data.imageUrl;
  if (typeof imageUrl !== 'string' || !/^https:\/\//i.test(imageUrl)) throw new Error('DFS API returned no usable image.');
  const response = await axios.get(imageUrl, { responseType: 'arraybuffer', timeout: 30_000, maxContentLength: MAX_IMAGE_BYTES, maxBodyLength: MAX_IMAGE_BYTES, headers: { Accept: 'image/*', 'User-Agent': 'Mozilla/5.0' } });
  const mime = String(response.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
  const image = Buffer.from(response.data || []);
  if (!mime.startsWith('image/') || !image.length || image.length > MAX_IMAGE_BYTES) throw new Error('DFS API image link returned invalid or oversized media.');
  return { image, mime };
}

module.exports = {
  commands: ['waifu', 'anime2'],
  async run(ctx) {
    const { socket, from, msg, footer, command } = ctx;
    await socket.sendMessage(from, { react: { text: '🌸', key: msg.key } });
    try {
      const result = await getWaifuImage();
      await socket.sendMessage(from, { image: result.image, mimetype: result.mime, caption: [command === 'anime2' ? '🌸 *ANIME IMAGE*' : '🌸 *RANDOM WAIFU*', 'Powered by ABZTECH Anime API via DFS', footer].filter(Boolean).join('\n\n') }, { quoted: msg });
    } catch (error) {
      console.error('[WAIFU] DFS request failed:', error.message);
      await socket.sendMessage(from, { text: 'Could not fetch a waifu image right now. Please try again shortly.' }, { quoted: msg });
    }
  }
};

module.exports.getWaifuImage = getWaifuImage;
