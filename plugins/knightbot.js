'use strict';

const axios = require('axios');
const { knightBase, knightKey, pickUrl, pickAiText } = require('../lib/api');
const { redDragon, cleanFileName } = require('../lib/response-style');

const TIMEOUT = 60000;
const MEDIA_LIMIT = 20 * 1024 * 1024;

const ROUTES = {
  stalktiktok: ['/api/stalk/tiktok', 'TikTok username or URL'],
  ttstalk: ['/api/stalk/tiktok', 'TikTok username or URL'],
  stalkinstagram: ['/api/stalk/instagram', 'Instagram username or URL'],
  igstalk: ['/api/stalk/instagram', 'Instagram username or URL'],
  stalkgithub: ['/api/stalk/github', 'GitHub username'],
  githubstalk: ['/api/stalk/github', 'GitHub username'],
  lyrics: ['/api/lyrics', 'song name or artist'],
  ssweb: ['/api/ssweb', 'public webpage URL'],
  screenshot: ['/api/ssweb', 'public webpage URL'],
  tts: ['/api/tts', 'text'],
  qr: ['/api/qr', 'text or URL'],
  nsfw: ['/api/tools/nsfw', 'public image URL'],
  upload: ['/api/tools/upload', 'public media URL'],
  blur: ['/api/img/blur', 'public image URL'],
  imageblur: ['/api/img/blur', 'public image URL'],
  welcome: ['/api/card/welcome', 'name or phone number'],
  goodbye: ['/api/card/goodbye', 'name'],
  rank: ['/api/card/rank', 'name'],
  quote: ['/api/card/quote', 'quote text'],
  wanted: ['/api/card/wanted', 'name'],
  jail: ['/api/card/jail', 'name'],
  ytcard: ['/api/yt/card', 'YouTube URL'],
  joke: ['/api/fun/joke', 'optional topic'],
  meme: ['/api/fun/joke', 'meme'],
  roast: ['/api/fun/joke', 'person to roast'],
  flirt: ['/api/fun/joke', 'person to flirt with'],
  neko: ['/api/anime/neko', 'optional type'],
  animepics: ['/api/anime/neko', 'optional type'],
  animeinfo: ['/api/anime/random', 'optional topic'],
  randomanime: ['/api/anime/random', 'optional topic'],
  animequote: ['/api/anime/quotes', 'optional character or show'],
  animequotes: ['/api/anime/quotes', 'optional character or show'],
  gif: ['/api/gif', 'reaction name'],
  faketweet: ['/api/fake/tweet', 'tweet text'],
  fakeytcomment: ['/api/fake/ytcomment', 'comment text'],
  translate: ['/api/tools/translate', 'text | language'],
  weather: ['/api/tools/weather', 'city'],
  define: ['/api/tools/define', 'English word'],
  dictionary: ['/api/tools/define', 'English word'],
  wiki: ['/api/tools/wiki', 'search term'],
  wikipedia: ['/api/tools/wiki', 'search term'],
  currency: ['/api/tools/currency', 'currency pair or amount'],
  exchange: ['/api/tools/currency', 'currency pair or amount'],
  npm: ['/api/tools/npm', 'package name'],
  npmpackage: ['/api/tools/npm', 'package name'],
  country: ['/api/tools/country', 'country name'],
  calc: ['/api/tools/calc', 'math expression'],
  calculator: ['/api/tools/calc', 'math expression'],
  time: ['/api/tools/time', 'timezone'],
  worldtime: ['/api/tools/time', 'timezone'],
  bible: ['/api/religion/bible', 'verse reference'],
  quran: ['/api/religion/quran', 'surah and ayah or random'],
  trivia: ['/api/game/trivia', 'optional category'],
  truthapi: ['/api/game/truth', 'truth or dare'],
  dareapi: ['/api/game/truth', 'truth or dare'],
  riddle: ['/api/game/riddle', 'optional topic']
};

const COMMANDS = Object.keys(ROUTES);

function textArgs(args) {
  return (Array.isArray(args) ? args.join(' ') : String(args || '')).trim().slice(0, 1500);
}

function clean(value, fallback = '') {
  return String(value ?? fallback).replace(/[\r\n]+/g, ' ').trim();
}

function findText(data) {
  const direct = pickAiText(data);
  if (direct) return direct;
  const values = [data?.result?.text, data?.result?.answer, data?.result?.message, data?.data?.text, data?.data?.answer];
  return values.find(value => typeof value === 'string' && value.trim())?.trim() || null;
}

function findMedia(data) {
  const result = data?.result || data?.data || data;
  const rawUrl = result?.download || result?.downloadUrl || result?.download_url || result?.url || result?.image || result?.imageUrl || result?.audio || result?.video;
  const url = pickUrl(result) || rawUrl;
  if (typeof url !== 'string') return null;
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith('/')) return `${knightBase()}${url}`;
  return null;
}

function paramsFor(command, query) {
  const params = { apikey: knightKey() };
  if (['ssweb', 'screenshot', 'tts', 'qr', 'nsfw', 'upload', 'blur', 'imageblur', 'welcome', 'goodbye', 'rank', 'quote', 'wanted', 'jail', 'ytcard', 'faketweet', 'fakeytcomment', 'neko', 'animepics', 'gif'].includes(command)) params.json = 1;
  if (!query) return params;
  if (['weather'].includes(command)) params.city = query;
  else if (['define', 'dictionary'].includes(command)) params.word = query;
  else if (['wiki', 'wikipedia', 'npm', 'npmpackage', 'country', 'time', 'worldtime'].includes(command)) params.q = query;
  else if (['qr', 'tts', 'quote', 'faketweet', 'fakeytcomment', 'calc', 'calculator'].includes(command)) params.text = query;
  else if (['ssweb', 'screenshot', 'nsfw', 'upload', 'blur', 'imageblur', 'ytcard'].includes(command)) params.url = query;
  else if (['translate'].includes(command)) {
    const split = query.split('|').map(value => value.trim());
    params.text = split[0];
    if (split[1]) params.lang = split[1];
  } else if (['currency', 'exchange'].includes(command)) params.from = query;
  else params.q = query;
  return params;
}

async function callApi(command, args) {
  const [route] = ROUTES[command];
  const query = textArgs(args);
  const response = await axios.get(`${knightBase()}${route}`, {
    params: paramsFor(command, query),
    timeout: TIMEOUT,
    validateStatus: () => true,
    headers: { Accept: 'application/json', 'User-Agent': 'RedDragon-WhatsApp-Bot/1.0' }
  });
  const data = response.data;
  if (response.status >= 400 || data?.success === false || data?.status === false) {
    throw new Error(data?.message || data?.error || data?.result?.error || `Knightbot API HTTP ${response.status}`);
  }
  return { data, query };
}

async function download(url) {
  const response = await axios.get(url, {
    responseType: 'arraybuffer',
    timeout: TIMEOUT,
    maxContentLength: MEDIA_LIMIT,
    maxBodyLength: MEDIA_LIMIT,
    validateStatus: status => status >= 200 && status < 300
  });
  const buffer = Buffer.from(response.data);
  if (!buffer.length) throw new Error('Knightbot returned an empty media file.');
  if (buffer.length > MEDIA_LIMIT) throw new Error('Returned media exceeds the 20 MB limit.');
  return { buffer, mime: response.headers?.['content-type']?.split(';')[0] || 'application/octet-stream' };
}

function usage(command) {
  return `Usage: .${command} <${ROUTES[command][1]}>`;
}

async function sendResult(ctx, command, data, query) {
  const { socket, from, msg, footer } = ctx;
  const mediaUrl = findMedia(data);
  if (mediaUrl) {
    const media = await download(mediaUrl);
    const label = command.toUpperCase();
    if (media.mime.startsWith('image/')) {
      await socket.sendMessage(from, { image: media.buffer, mimetype: media.mime, caption: redDragon(label, query ? [query] : ['Knightbot API'], footer) }, { quoted: msg });
    } else if (media.mime.startsWith('audio/')) {
      await socket.sendMessage(from, { audio: media.buffer, mimetype: media.mime, ptt: false }, { quoted: msg });
    } else if (media.mime.startsWith('video/')) {
      await socket.sendMessage(from, { video: media.buffer, mimetype: media.mime, caption: redDragon(label, query ? [query] : ['Knightbot API'], footer) }, { quoted: msg });
    } else {
      await socket.sendMessage(from, { document: media.buffer, mimetype: media.mime, fileName: cleanFileName(`${command}.bin`), caption: redDragon(label, ['Knightbot API'], footer) }, { quoted: msg });
    }
    return;
  }
  const text = findText(data) || JSON.stringify(data?.result || data?.data || data, null, 2).slice(0, 3500);
  await socket.sendMessage(from, { text: redDragon(command.toUpperCase(), [text], footer) }, { quoted: msg });
}

module.exports = {
  commands: COMMANDS,
  ROUTES,
  paramsFor,
  findMedia,
  findText,
  async run(ctx) {
    const { socket, from, msg, command, args, footer } = ctx;
    if (ctx.skipNetwork) {
      await socket.sendMessage(from, { text: `${command}: network smoke test skipped.` }, { quoted: msg });
      return;
    }
    const query = textArgs(args);
    if (!query && !['joke', 'meme', 'roast', 'flirt', 'neko', 'animepics', 'animeinfo', 'randomanime', 'animequote', 'animequotes', 'gif', 'trivia', 'riddle'].includes(command)) {
      await socket.sendMessage(from, { text: redDragon(command.toUpperCase(), [usage(command)], footer) }, { quoted: msg });
      return;
    }
    await socket.sendMessage(from, { react: { text: '⏳', key: msg.key } }).catch(() => {});
    try {
      const { data } = await callApi(command, args);
      await sendResult(ctx, command, data, query);
    } catch (error) {
      console.error(`[knightbot:${command}]`, error.message);
      await socket.sendMessage(from, { text: redDragon(`${command.toUpperCase()} ERROR`, [error.message], footer) }, { quoted: msg });
    }
  }
};
