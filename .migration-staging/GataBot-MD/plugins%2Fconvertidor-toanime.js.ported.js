'use strict';

const axios = require('axios');
const config = require('../config');
const { redDragon } = require('../lib/response-style');
const { readMedia, uploadToUrl } = require('./converter');

const REQUEST_TIMEOUT_MS = 45_000;
const MAX_RESULT_BYTES = 15 * 1024 * 1024;

function configuredProviders(imageUrl) {
  const providers = [];

  if (config.APIKeys?.lol) {
    const endpoint = new URL('/api/imagetoanime', config.APIs?.lol || 'https://api.lolhuman.xyz');
    endpoint.searchParams.set('apikey', config.APIKeys.lol);
    endpoint.searchParams.set('img', imageUrl);
    providers.push({ name: 'LolHuman', url: endpoint.toString() });
  }

  if (process.env.ZAHWAZEIN_API_KEY) {
    const endpoint = new URL('https://api.zahwazein.xyz/photoeditor/jadianime');
    endpoint.searchParams.set('url', imageUrl);
    endpoint.searchParams.set('apikey', process.env.ZAHWAZEIN_API_KEY);
    providers.push({ name: 'Zahwazein', url: endpoint.toString() });
  }

  if (process.env.CALIPH_API_KEY) {
    const endpoint = new URL('https://api.caliph.biz.id/api/animeai');
    endpoint.searchParams.set('img', imageUrl);
    endpoint.searchParams.set('apikey', process.env.CALIPH_API_KEY);
    providers.push({ name: 'Caliph', url: endpoint.toString() });
  }

  return providers;
}

async function requestAnimeImage(provider) {
  const response = await axios.get(provider.url, {
    responseType: 'arraybuffer',
    timeout: REQUEST_TIMEOUT_MS,
    maxContentLength: MAX_RESULT_BYTES,
    maxBodyLength: MAX_RESULT_BYTES,
    maxRedirects: 3,
    headers: { Accept: 'image/*' }
  });

  const mime = String(response.headers?.['content-type'] || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  const buffer = Buffer.from(response.data || []);

  if (!mime.startsWith('image/') || !buffer.length) {
    throw new Error('The provider did not return an image.');
  }
  return { buffer, mime };
}

module.exports = {
  commands: ['jadianime', 'toanime'],

  async run(ctx) {
    const { socket, from, msg, prefix = '.', footer } = ctx;

    try {
      const media = await readMedia(msg);
      if (!media.mime.toLowerCase().startsWith('image/')) {
        await socket.sendMessage(from, {
          text: redDragon('TO ANIME', ['Reply to an image or send an image with this command.'], footer)
        }, { quoted: msg });
        return;
      }

      await socket.sendMessage(from, {
        text: redDragon('TO ANIME', [
          'Your image will be uploaded to a public temporary media host and processed by a third-party image service.',
          'Starting the command submits the image for conversion.'
        ], footer)
      }, { quoted: msg });

      const imageUrl = await uploadToUrl(media);
      const providers = configuredProviders(imageUrl);
      if (!providers.length) {
        throw new Error('No conversion API key is configured. Set LOLHUMAN_API_KEY, ZAHWAZEIN_API_KEY, or CALIPH_API_KEY.');
      }

      let result = null;
      for (const provider of providers) {
        try {
          result = await requestAnimeImage(provider);
          break;
        } catch {
          console.warn(`[TO-ANIME] ${provider.name} provider failed.`);
        }
      }

      if (!result) {
        throw new Error('All configured image conversion providers are unavailable. Please try again later.');
      }

      await socket.sendMessage(from, {
        image: result.buffer,
        mimetype: result.mime,
        caption: redDragon('ANIME IMAGE', ['Conversion completed.'], footer)
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('TO ANIME ERROR', [
          error.message || 'The image could not be converted. Please try again later.',
          `Usage: ${prefix}toanime (reply to an image)`
        ], footer)
      }, { quoted: msg });
    }
  }
};
