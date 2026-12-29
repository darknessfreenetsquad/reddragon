'use strict';

const { redDragon } = require('../lib/response-style');

// These fixed endpoints reproduce the image effects exposed by the inspected source.
// User text is sent to the selected third-party provider to render the requested image.
const EFFECTS = {
  logohacker: { host: 'api.lolhuman.xyz', path: '/api/ephoto1/anonymhacker', field: 'text' },
  aovwallpaper: { host: 'api.lolhuman.xyz', path: '/api/ephoto1/aovwall', field: 'text' },
  link1: { host: 'api.lolhuman.xyz', path: '/api/creator1/affect', field: 'img' },
  logofreefire: { host: 'api.lolhuman.xyz', path: '/api/ephoto1/freefire', field: 'text' },
  meme1: { host: 'api.lolhuman.xyz', path: '/api/meme4', field: 'text' },
  meme2: { host: 'api.lolhuman.xyz', path: '/api/creator/kannagen', field: 'text' },
  boom: { host: 'violetics.pw', path: '/api/ephoto360/boom-comic', field: 'text' },
  graffiticartoon: { host: 'violetics.pw', path: '/api/ephoto360/cartoon-graffiti', field: 'text' },
  girlgamer: { host: 'violetics.pw', path: '/api/ephoto360/cute-girl-gamer', field: 'text' },
  firework: { host: 'violetics.pw', path: '/api/ephoto360/firework-effect', field: 'text' },
  cardchristmas: { host: 'violetics.pw', path: '/api/ephoto360/card-christmas', field: 'text' },
  flowercard: { host: 'violetics.pw', path: '/api/ephoto360/flower-card', field: 'text' },
  gold: { host: 'violetics.pw', path: '/api/ephoto360/gold-effect', field: 'text' },
  handlove: { host: 'violetics.pw', path: '/api/ephoto360/hand-love', field: 'text' },
  heartcup: { host: 'violetics.pw', path: '/api/ephoto360/heart-cup', field: 'text' },
  heartflashlight: { host: 'violetics.pw', path: '/api/ephoto360/heart-flashlight', field: 'text' },
  birthdaycake: { host: 'violetics.pw', path: '/api/ephoto360/birthday-cake', field: 'text' },
  birthdaycake2: { host: 'violetics.pw', path: '/api/ephoto360/birthday-cake10', field: 'text' },
  birthdaycake3: { host: 'violetics.pw', path: '/api/ephoto360/birthday-cake2', field: 'text' },
  facebooksilverplay: { host: 'violetics.pw', path: '/api/ephoto360/facebook-silver-play-button', field: 'text' },
  facebooksilverplay2: { host: 'violetics.pw', path: '/api/ephoto360/facebook-gold-play-button', field: 'text' },
  neonsantin: { host: 'violetics.pw', path: '/api/ephoto360/neon-satin', field: 'text' },
  womenday: { host: 'violetics.pw', path: '/api/ephoto360/women-day', field: 'text' },
  summerysand: { host: 'violetics.pw', path: '/api/ephoto360/summerysand', field: 'text' },
  wetglass: { host: 'violetics.pw', path: '/api/ephoto360/wet-glass', field: 'text' },
  mylove: { host: 'violetics.pw', path: '/api/ephoto360/my-love', field: 'text' },
  pikachu: { host: 'violetics.pw', path: '/api/ephoto360/pikachu', field: 'text' },
  logochristmas: { host: 'violetics.pw', path: '/api/ephoto360/christmas-snow', field: 'text', publicKey: 'beta' }
};

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_TEXT_LENGTH = 160;
const COMMANDS = Object.keys(EFFECTS);

function messageText(msg) {
  if (!msg) return '';
  if (typeof msg.text === 'string') return msg.text;
  const content = msg.message || msg;
  return content.conversation ||
    content.extendedTextMessage?.text ||
    content.imageMessage?.caption ||
    content.videoMessage?.caption ||
    content.documentMessage?.caption || '';
}

function invokedCommand(ctx) {
  if (typeof ctx.command === 'string') return ctx.command.replace(/^\//, '').toLowerCase();
  const text = messageText(ctx.msg).trim();
  if (!text.startsWith(ctx.prefix || '.')) return '';
  return text.slice((ctx.prefix || '.').length).trim().split(/\s+/, 1)[0].toLowerCase();
}

function configuredApiKey(ctx) {
  const config = ctx.config || {};
  return config.EPHOTO360_API_KEY || config.LOLHUMAN_API_KEY || config.VIOLETICS_API_KEY || '';
}

function publicImageUrl(value) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('The image address is invalid. Provide a public HTTPS image URL.');
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || !parsed.hostname ||
      parsed.hostname === 'localhost' || parsed.hostname.endsWith('.localhost') ||
      parsed.hostname.endsWith('.local') || /^\d+(?:\.\d+){3}$/.test(parsed.hostname) ||
      parsed.hostname.includes(':')) {
    throw new Error('Only public HTTPS image addresses are accepted.');
  }
  return parsed.toString();
}

async function readBoundedImage(response) {
  const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!response.ok || !type.startsWith('image/')) {
    throw new Error('The image provider did not return an image. Try again later.');
  }
  const declaredSize = Number(response.headers.get('content-length') || 0);
  if (declaredSize > MAX_IMAGE_BYTES) throw new Error('The generated image exceeds the size limit.');
  if (!response.body || typeof response.body.getReader !== 'function') {
    const data = Buffer.from(await response.arrayBuffer());
    if (data.length > MAX_IMAGE_BYTES) throw new Error('The generated image exceeds the size limit.');
    return { data, type };
  }

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_IMAGE_BYTES) {
        await reader.cancel();
        throw new Error('The generated image exceeds the size limit.');
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  return { data: Buffer.concat(chunks, total), type };
}

async function fetchImage(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'error',
      signal: controller.signal,
      headers: { accept: 'image/*' }
    });
    return await readBoundedImage(response);
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('The image provider timed out. Please try again.');
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function themed(title, lines, ctx) {
  const fallback = [title, ...lines, ctx.footer].filter(Boolean).join('\n');
  return redDragon(title, lines, fallback);
}

module.exports = {
  commands: COMMANDS,

  async run(ctx) {
    const { socket, from, msg, args = [], prefix = '.' } = ctx;
    if (!socket || !from || !msg) return;

    const command = invokedCommand(ctx);
    const effect = EFFECTS[command];
    if (!effect) return;

    const input = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
    if (!input) {
      await socket.sendMessage(from, {
        text: themed('Text image effects', [`Enter text for the ${command} effect.`, `Example: ${prefix}${command} Red Dragon`], ctx)
      }, { quoted: msg });
      return;
    }
    if (input.length > MAX_TEXT_LENGTH) {
      await socket.sendMessage(from, {
        text: themed('Text is too long', [`Use no more than ${MAX_TEXT_LENGTH} characters.`, `The text is sent to a third-party image provider.`, ctx.footer].filter(Boolean), ctx)
      }, { quoted: msg });
      return;
    }

    let value = input;
    if (effect.field === 'img') {
      try {
        value = publicImageUrl(input);
      } catch (error) {
        await socket.sendMessage(from, { text: themed('Invalid image address', [error.message], ctx) }, { quoted: msg });
        return;
      }
    }

    const apiKey = configuredApiKey(ctx);
    if (!apiKey && !effect.publicKey) {
      await socket.sendMessage(from, {
        text: themed('Image service is not configured', ['Set EPHOTO360_API_KEY in the bot configuration before using this effect.'], ctx)
      }, { quoted: msg });
      return;
    }

    const params = new URLSearchParams({ [effect.field]: value });
    if (effect.publicKey) params.set('apikey', effect.publicKey);
    else params.set('apikey', apiKey);
    const endpoint = `https://${effect.host}${effect.path}?${params.toString()}`;

    await socket.sendMessage(from, {
      text: themed('Creating image', [`Rendering the ${command} effect. Please wait.`, 'Your input is sent to the configured image provider.'], ctx)
    }, { quoted: msg });

    try {
      const { data, type } = await fetchImage(endpoint);
      const extension = type === 'image/jpeg' ? 'jpg' : type === 'image/webp' ? 'webp' : 'png';
      await socket.sendMessage(from, {
        image: data,
        mimetype: type,
        fileName: `${command}.${extension}`,
        caption: themed('Image ready', [`Effect: ${command}`], ctx)
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, {
        text: themed('Image creation failed', [error.message || 'The provider returned an unexpected response. Please try again.'], ctx)
      }, { quoted: msg });
    }
  }
};
