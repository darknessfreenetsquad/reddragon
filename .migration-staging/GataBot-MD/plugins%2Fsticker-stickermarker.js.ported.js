'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');
const { readMedia, uploadToUrl } = require('./converter');
const { sticker } = require('../lib/sticker');

const EFFECTS = ['jail', 'gay', 'glass', 'wasted', 'triggered', 'lolice', 'simpcard', 'horny'];
const MAX_EFFECT_IMAGE_BYTES = 10 * 1024 * 1024;
const EFFECT_API_BASE = 'https://some-random-api.ml/canvas/';

function usageText(prefix) {
  const commandPrefix = prefix || '.';
  return [
    `Usage: ${commandPrefix}stickermaker <effect>`,
    'Reply to a JPEG or PNG image with the command.',
    'Available effects:',
    EFFECTS.map(effect => `• ${effect}`).join('\n')
  ].join('\n');
}

async function fetchEffectImage(effect, avatarUrl) {
  const endpoint = new URL(encodeURIComponent(effect), EFFECT_API_BASE);
  endpoint.searchParams.set('avatar', avatarUrl);

  const response = await axios.get(endpoint.toString(), {
    responseType: 'arraybuffer',
    timeout: 30000,
    maxContentLength: MAX_EFFECT_IMAGE_BYTES,
    maxBodyLength: MAX_EFFECT_IMAGE_BYTES,
    headers: { Accept: 'image/*' }
  });
  const mime = String(response.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
  const image = Buffer.from(response.data);
  if (!mime.startsWith('image/') || image.length === 0) {
    throw new Error('The effects service did not return a valid image.');
  }
  if (image.length > MAX_EFFECT_IMAGE_BYTES) {
    throw new Error('The processed image exceeds the 10 MB limit.');
  }
  return { buffer: image, mime };
}

module.exports = {
  commands: ['stickmaker', 'stickermaker', 'stickermarker', 'cs'],
  async run(ctx) {
    const { socket, from, msg, args = [], prefix, footer } = ctx;
    const effect = args.join(' ').trim().toLowerCase();
    if (!EFFECTS.includes(effect)) {
      await socket.sendMessage(from, {
        text: redDragon('STICKER EFFECT', [usageText(prefix)], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const media = await readMedia(msg);
      if (!/^image\/(?:jpe?g|png)$/i.test(media.mime)) {
        throw new Error('Reply to a JPEG or PNG image.');
      }

      // The source feature uses a public image host so its fixed effects API can access the image.
      const avatarUrl = await uploadToUrl(media);
      const processed = await fetchEffectImage(effect, avatarUrl);

      try {
        const stickerBuffer = await sticker(processed.buffer, null, 'REDDRAGON', 'Red Dragon');
        await socket.sendMessage(from, { sticker: stickerBuffer }, { quoted: msg });
      } catch (conversionError) {
        // Match the source fallback: deliver the processed image if sticker conversion fails.
        await socket.sendMessage(from, {
          image: processed.buffer,
          mimetype: processed.mime,
          caption: redDragon('STICKER EFFECT', [
            'Sticker conversion failed; here is the processed image instead.'
          ], footer)
        }, { quoted: msg });
      }
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('STICKER EFFECT ERROR', [
          error.message || 'The image effect could not be applied.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
