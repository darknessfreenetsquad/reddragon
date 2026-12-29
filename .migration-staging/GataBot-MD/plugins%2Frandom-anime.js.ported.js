'use strict';

const axios = require('axios');
const cheerio = require('cheerio');
const { redDragon } = require('../lib/response-style');

const TIMEOUT_MS = 20000;
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const RAW_BASE = 'https://raw.githubusercontent.com/BrunoSobrino/TheMystic-Bot-MD/master/src/JSON/';
const RANDOM_TEXT_BASE = 'https://raw.githubusercontent.com/ArugaZ/grabbed-results/main/random/';

const ANIME_NAMES = [
  'akira', 'akiyama', 'anna', 'asuna', 'ayuzawa', 'boruto', 'chiho', 'chitoge',
  'deidara', 'erza', 'elaina', 'eba', 'emilia', 'hestia', 'hinata', 'inori',
  'isuzu', 'itachi', 'itori', 'kaga', 'kagura', 'kaori', 'keneki', 'kotori',
  'kurumi', 'madara', 'mikasa', 'miku', 'minato', 'naruto', 'nezuko', 'sagiri',
  'sasuke', 'sakura', 'cosplay'
];

const WALLPAPER_QUERIES = {
  wpmontana: 'mountain',
  pubg: ['pubg', 'playerunknowns battlegrounds', 'pubg mobile'],
  wpgaming: ['gaming', 'gamers', 'video game'],
  wpaesthetic: 'aesthetic',
  pentol: 'milk y mocha',
  caricatura: 'cartoon network',
  ciberespacio: 'cyberspace',
  technology: 'technology',
  doraemon: 'doraemon',
  hacker: 'hacker',
  planeta: 'planet'
};

const COMMANDS = [
  ...ANIME_NAMES,
  'blackpink', 'cristianoronaldo', 'cr7', 'cat', 'itzy', 'kpopitzy', 'kpop',
  'messi', 'neko', 'waifu2', 'wpmontana', 'pubg', 'wpgaming', 'wpaesthetic',
  'wprandom', 'coffee', 'pentol', 'caricatura', 'ciberespacio', 'technology',
  'doraemon', 'hacker', 'planeta', 'chica', 'chico', 'clima', 'clima2', 'clima3'
];

function pick(items) {
  if (!Array.isArray(items) || !items.length) throw new Error('The image source returned no results.');
  return items[Math.floor(Math.random() * items.length)];
}

function httpsUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    return url.protocol === 'https:' ? url.href : null;
  } catch (_) {
    return null;
  }
}

async function getBuffer(url, accept = 'image/*') {
  const safeUrl = httpsUrl(url);
  if (!safeUrl) throw new Error('The provider returned an invalid secure media URL.');

  const response = await axios.get(safeUrl, {
    responseType: 'arraybuffer',
    timeout: TIMEOUT_MS,
    maxContentLength: MAX_IMAGE_BYTES,
    maxBodyLength: MAX_IMAGE_BYTES,
    validateStatus: status => status >= 200 && status < 300,
    headers: { Accept: accept, 'User-Agent': 'RedDragon-WhatsApp-Bot/1.0' }
  });
  const mime = String(response.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
  const buffer = Buffer.from(response.data || []);
  if (!mime.startsWith('image/') || !buffer.length || buffer.length > MAX_IMAGE_BYTES) {
    throw new Error('The provider did not return a usable image (12 MB maximum).');
  }
  return { buffer, mime };
}

async function sendImage(ctx, url, caption) {
  const { socket, from, msg, footer } = ctx;
  const { buffer, mime } = await getBuffer(url);
  await socket.sendMessage(from, {
    image: buffer,
    mimetype: mime,
    caption: redDragon(caption, [], footer)
  }, { quoted: msg });
}

async function getJsonArray(url) {
  const response = await axios.get(url, {
    timeout: TIMEOUT_MS,
    maxContentLength: 2 * 1024 * 1024,
    headers: { Accept: 'application/json', 'User-Agent': 'RedDragon-WhatsApp-Bot/1.0' }
  });
  if (!Array.isArray(response.data)) throw new Error('The image list has an unexpected format.');
  return response.data;
}

async function getTextList(url) {
  const response = await axios.get(url, {
    timeout: TIMEOUT_MS,
    maxContentLength: 1024 * 1024,
    headers: { Accept: 'text/plain', 'User-Agent': 'RedDragon-WhatsApp-Bot/1.0' }
  });
  return String(response.data || '').split(/\r?\n/).map(httpsUrl).filter(Boolean);
}

async function getWallpaper(query) {
  const response = await axios.get('https://www.besthdwallpaper.com/search', {
    params: { CurrentPage: '1', q: query },
    timeout: TIMEOUT_MS,
    maxContentLength: 5 * 1024 * 1024,
    headers: { Accept: 'text/html', 'User-Agent': 'Mozilla/5.0 (compatible; RedDragonBot/1.0)' }
  });
  const $ = cheerio.load(response.data);
  const images = [];
  $('div.grid-item picture img').each((_, image) => {
    const source = $(image).attr('data-src') || $(image).attr('src');
    const valid = httpsUrl(source);
    if (valid) images.push(valid);
  });
  return pick(images);
}

async function getRandomImage(command) {
  if (ANIME_NAMES.includes(command)) {
    const images = await getJsonArray(`${RAW_BASE}anime-${command}.json`);
    return pick(images);
  }
  if (command === 'cr7' || command === 'cristianoronaldo') {
    return pick(await getJsonArray(`${RAW_BASE}CristianoRonaldo.json`));
  }
  if (command === 'messi') return pick(await getJsonArray(`${RAW_BASE}Messi.json`));
  if (command === 'itzy' || command === 'kpopitzy') return pick(await getJsonArray(`${RAW_BASE}itzy.json`));
  if (command === 'wprandom') return pick(await getJsonArray(`${RAW_BASE}wprandom.json`));
  if (command === 'neko') return pick(await getTextList(`${RANDOM_TEXT_BASE}anime/neko.txt`));
  if (command === 'blackpink') return pick(await getTextList(`${RANDOM_TEXT_BASE}kpop/blackpink.txt`));
  if (WALLPAPER_QUERIES[command]) {
    const queries = Array.isArray(WALLPAPER_QUERIES[command]) ? WALLPAPER_QUERIES[command] : [WALLPAPER_QUERIES[command]];
    return getWallpaper(pick(queries));
  }
  if (command === 'cat') {
    const response = await axios.get('https://api.thecatapi.com/v1/images/search', {
      timeout: TIMEOUT_MS,
      maxContentLength: 256 * 1024,
      headers: { Accept: 'application/json' }
    });
    return response.data?.[0]?.url;
  }
  if (command === 'waifu2') {
    const response = await axios.get('https://api.waifu.pics/sfw/waifu', {
      timeout: TIMEOUT_MS,
      maxContentLength: 256 * 1024,
      headers: { Accept: 'application/json' }
    });
    return response.data?.url;
  }
  if (command === 'coffee') return 'https://coffee.alexflipnote.dev/random';
  if (command === 'chica') return 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=900&auto=format&fit=crop';
  if (command === 'chico') return 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=900&auto=format&fit=crop';
  return null;
}

function weatherScreenshot(language, location) {
  const host = language === 'es' ? 'https://es.wttr.in' : language === 'pt' ? 'https://pt.wttr.in' : 'https://en.wttr.in';
  return `https://image.thum.io/get/width/800/crop/580/${host}/${encodeURIComponent(location)}?m`;
}

async function sendKpop(ctx, selection) {
  const { socket, from, msg, args = [], prefix = '.', footer } = ctx;
  const available = ['blackpink', 'exo', 'bts'];
  const choice = String(selection || '').toLowerCase();
  if (!available.includes(choice)) {
    const lines = choice
      ? ['That search is not available. Choose: ' + available.join(', ')]
      : [`Usage: ${prefix}kpop <group>`, 'Available groups: ' + available.join(', ')];
    await socket.sendMessage(from, { text: redDragon('K-POP IMAGE', lines, footer) }, { quoted: msg });
    return;
  }

  const images = await getTextList(`${RANDOM_TEXT_BASE}kpop/${choice}.txt`);
  await sendImage(ctx, pick(images), `RANDOM ${choice.toUpperCase()} IMAGE`);
}

async function runWeather(ctx) {
  const { socket, from, msg, command, args = [], prefix = '.', footer } = ctx;
  const location = args.join(' ').trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 80);
  if (!location) {
    const lang = command === 'clima2' ? 'English' : command === 'clima3' ? 'Portuguese' : 'Spanish';
    await socket.sendMessage(from, {
      text: redDragon('WEATHER IMAGE', [`Enter a country and city to view the weather in ${lang}.`, `Example: ${prefix}${command} Paris`], footer)
    }, { quoted: msg });
    return;
  }
  const language = command === 'clima2' ? 'en' : command === 'clima3' ? 'pt' : 'es';
  const title = language === 'en' ? 'WEATHER' : language === 'pt' ? 'WEATHER (PORTUGUESE)' : 'WEATHER (SPANISH)';
  await sendImage(ctx, weatherScreenshot(language, location), `${title}: ${location}`);
}

module.exports = {
  commands: COMMANDS,
  async run(ctx) {
    const { socket, from, msg, command, args = [], prefix = '.', footer } = ctx;
    const selectedCommand = String(command || '').toLowerCase();

    try {
      if (selectedCommand === 'kpop') return await sendKpop(ctx, args[0]);
      if (selectedCommand === 'clima' || selectedCommand === 'clima2' || selectedCommand === 'clima3') {
        return await runWeather(ctx);
      }
      const url = await getRandomImage(selectedCommand);
      if (!httpsUrl(url)) throw new Error('The image source returned no valid HTTPS image.');
      const title = selectedCommand === 'waifu2' ? 'RANDOM WAIFU IMAGE' : `RANDOM ${selectedCommand.toUpperCase()} IMAGE`;
      await sendImage(ctx, url, title);
    } catch (error) {
      console.error(`[RANDOM-ANIME] ${selectedCommand} failed:`, error.message);
      await socket.sendMessage(from, {
        text: redDragon('IMAGE REQUEST FAILED', [error.message || 'The media provider is unavailable. Please try again later.', `Command: ${prefix}${selectedCommand}`], footer)
      }, { quoted: msg });
    }
  }
};
