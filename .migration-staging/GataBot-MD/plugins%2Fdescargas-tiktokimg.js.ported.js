'use strict';

// Staged port for the target bot's plugin loader; intended for plugins/ when reviewed.
const { redDragon } = require('../lib/response-style');

const MAX_IMAGES = 6;
const API_ENDPOINT = 'https://api.lolhuman.xyz/api/tiktokslide';

function getApiKey(ctx) {
  const config = ctx.config || {};
  const helperValue = typeof ctx.getConfig === 'function'
    ? ctx.getConfig('LOLHUMAN_API_KEY')
    : '';

  return helperValue
    || config.LOLHUMAN_API_KEY
    || config.lolhumanApiKey
    || config.lolkeysapi
    || process.env.LOLHUMAN_API_KEY
    || '';
}

function isTikTokUrl(value) {
  try {
    const parsed = new URL(value);
    const hostname = parsed.hostname.toLowerCase();
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:')
      && (hostname === 'tiktok.com' || hostname.endsWith('.tiktok.com'));
  } catch {
    return false;
  }
}

function themed(title, lines, prefix) {
  // redDragon applies the project's standard REDDRAGON response layout.
  return redDragon(title, lines, `${title}: ${lines.join(' ')}`);
}

module.exports = {
  commands: ['ttimagen', 'tiktokimagen'],

  async run(ctx) {
    const { socket, from, msg, args = [], prefix = '.' } = ctx;
    const input = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();

    if (!input) {
      await socket.sendMessage(from, {
        text: themed('TikTok photo downloader', [`Usage: ${prefix}ttimagen https://www.tiktok.com/...`], prefix)
      }, { quoted: msg });
      return;
    }

    if (!isTikTokUrl(input)) {
      await socket.sendMessage(from, {
        text: themed('Invalid TikTok link', ['Provide an HTTP or HTTPS URL on tiktok.com or one of its subdomains.'], prefix)
      }, { quoted: msg });
      return;
    }

    const apiKey = getApiKey(ctx);
    if (!apiKey) {
      await socket.sendMessage(from, {
        text: themed('Downloader unavailable', ['Configure LOLHUMAN_API_KEY in the bot configuration before using this command.'], prefix)
      }, { quoted: msg });
      return;
    }

    try {
      const requestUrl = new URL(API_ENDPOINT);
      requestUrl.search = new URLSearchParams({ apikey: apiKey, url: input }).toString();

      const response = await fetch(requestUrl, { method: 'GET' });
      if (!response.ok) throw new Error(`Downloader returned HTTP ${response.status}`);

      const payload = await response.json();
      if (String(payload?.status) !== '200') {
        throw new Error('Downloader reported an unsuccessful response');
      }

      const rawImages = Array.isArray(payload.result) ? payload.result : [];
      const imageUrls = rawImages.filter((item) => {
        if (typeof item !== 'string') return false;
        try {
          return new URL(item).protocol === 'https:';
        } catch {
          return false;
        }
      });

      if (imageUrls.length === 0) throw new Error('No usable images were returned');

      const selectedImages = imageUrls.slice(0, MAX_IMAGES);
      for (let index = 0; index < selectedImages.length; index += 1) {
        const caption = themed('TikTok photo set', [`Image ${index + 1} of ${selectedImages.length}`], prefix);
        await socket.sendMessage(from, {
          image: { url: selectedImages[index] },
          ...(index === 0 ? { caption } : {})
        }, { quoted: msg });
      }

      if (imageUrls.length > MAX_IMAGES) {
        await socket.sendMessage(from, {
          text: themed('Photo limit applied', [`Only the first ${MAX_IMAGES} images were sent to keep the response bounded.`], prefix)
        }, { quoted: msg });
      }
    } catch (error) {
      console.error('[ttimagen] TikTok photo download failed:', error);
      await socket.sendMessage(from, {
        text: themed('TikTok download failed', ['The service could not provide this photo set. Please try again later.'], prefix)
      }, { quoted: msg });
    }
  }
};
