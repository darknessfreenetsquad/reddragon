'use strict';

const axios = require('axios');
const dfsApi = require('../lib/dfs-api');
const { redDragon } = require('../lib/response-style');

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

async function searchImages(query, count = 5) {
  try {
    const { data } = await dfsApi.get('/api/v1/bot/images/search', { q: query, count: Math.min(10, count) });
    const results = (Array.isArray(data.results) ? data.results : []).slice(0, count);
    if (results.length) return { source: data.source || 'Google Custom Search JSON API', results };
  } catch (error) {
    if (!['GOOGLE_IMAGE_SEARCH_NOT_CONFIGURED', 'GOOGLE_IMAGE_SEARCH_FAILED', 'BOT_API_NOT_CONFIGURED'].includes(error.code) && error.status !== 503 && error.status !== 502) throw error;
  }

  const { data } = await dfsApi.get('/api/v1/images/search', { q: query }, { protectedRoute: false });
  return {
    source: data.source || 'Wikimedia Commons',
    results: (Array.isArray(data.results) ? data.results : []).slice(0, count)
  };
}

module.exports = {
  commands: ['img'],
  searchImages,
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
      await socket.sendMessage(from, { text: redDragon('IMAGE SEARCH', ['Usage: .img <search query> <number 1-10>', 'Google Images is used only when its API is configured; otherwise results come from Wikimedia Commons.'], footer) }, { quoted: msg });
      return;
    }
    await socket.sendMessage(from, { react: { text: '🔎', key: msg.key } }).catch(() => {});
    try {
      const { source, results } = await searchImages(query, count);
      if (!results.length) throw new Error(`${source} returned no image results.`);
      let sent = 0;
      for (const result of results) {
        try {
          const response = await axios.get(result.imageUrl, { responseType: 'arraybuffer', timeout: 60_000, maxContentLength: MAX_IMAGE_BYTES, maxBodyLength: MAX_IMAGE_BYTES, headers: { 'User-Agent': 'Mozilla/5.0' } });
          const buffer = Buffer.from(response.data || []);
          const mime = String(response.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
          if (!buffer.length || !mime.startsWith('image/')) continue;
          const caption = sent === 0 ? redDragon('IMAGE SEARCH', [
            `Search: ${query.slice(0, 180)}`,
            `Provider: ${source}`,
            `Result: ${result.title || 'Untitled image'}`,
            result.sourceUrl ? `Source: ${result.sourceUrl}` : ''
          ], footer) : undefined;
          await socket.sendMessage(from, { image: buffer, caption }, { quoted: msg });
          sent += 1;
        } catch (error) { console.warn('[IMG] Image fetch failed:', error.message); }
      }
      if (!sent) throw new Error(`${source} returned results, but none could be fetched as an image.`);
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('IMAGE SEARCH FAILED', [error.message], footer) }, { quoted: msg });
    }
  }
};
