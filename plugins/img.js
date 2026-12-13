'use strict';

const axios = require('axios');
const dfsApi = require('../lib/dfs-api');
const { redDragon } = require('../lib/response-style');

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

async function searchImages(query, count = 5) {
  const { data } = await dfsApi.get('/api/v1/bot/images/search', { q: query, count: Math.min(10, count) });
  return (Array.isArray(data.results) ? data.results : []).slice(0, count);
}

module.exports = {
  commands: ['img'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const input = Array.isArray(args) ? [...args] : String(args || '').split(/\s+/).filter(Boolean);
    const count = input.length > 1 && /^\d+$/.test(input[input.length - 1]) ? Number(input.pop()) : 5;
    const query = input.join(' ').trim();
    if (count < 1 || count > 10) {
      await socket.sendMessage(from, { text: 'Please choose between 1 and 10 images per search.' }, { quoted: msg });
      return;
    }
    if (!query) {
      await socket.sendMessage(from, { text: redDragon('GOOGLE IMAGE SEARCH', ['Usage: .img <search query> <number 1-10>', 'Example: .img anime wallpapers 5'], footer) }, { quoted: msg });
      return;
    }
    await socket.sendMessage(from, { react: { text: '🔎', key: msg.key } });
    try {
      const results = await searchImages(query, count);
      if (!results.length) throw new Error('No Google Images results were returned.');
      let sent = 0;
      for (const result of results) {
        try {
          const response = await axios.get(result.imageUrl, { responseType: 'arraybuffer', timeout: 60_000, maxContentLength: MAX_IMAGE_BYTES, maxBodyLength: MAX_IMAGE_BYTES, headers: { 'User-Agent': 'Mozilla/5.0' } });
          const buffer = Buffer.from(response.data || []);
          const mime = String(response.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
          if (!buffer.length || !mime.startsWith('image/')) continue;
          const caption = sent === 0 ? redDragon('GOOGLE IMAGES', ['Search: ' + query.slice(0, 180), `Result: ${result.title}`, `Source: ${result.sourceUrl}`], footer) : undefined;
          await socket.sendMessage(from, { image: buffer, caption }, { quoted: msg });
          sent += 1;
        } catch (error) { console.warn('[IMG] Image fetch failed:', error.message); }
      }
      if (!sent) throw new Error('Google found results, but none could be fetched as an image.');
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('IMAGE SEARCH FAILED', [error.message], footer) }, { quoted: msg });
    }
  }
};
