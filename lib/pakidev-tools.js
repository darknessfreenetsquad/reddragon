'use strict';

const routesData = require('./pakidev-routes.json');
const { requestPakidev, getApiKey } = require('./pakidev-api');
const { redDragon } = require('./response-style');

const ROUTES = new Map(routesData.routes.map(route => [route.path, route]));
const MAX_QUERY_KEYS = 12;
const MAX_QUERY_VALUE = 3000;
const MAX_REPLY_LENGTH = 3400;
const RATE_LIMIT_MS = 3500;
const recentRequests = new Map();

// Existing bot commands that have a direct, relevant Pakidev counterpart.
// If no Pakidev key is configured, pair.js lets the original plugin run unchanged.
const COMMAND_ROUTES = Object.freeze({
  download: ['/aio', 'url'],
  fb: ['/facebook', 'url'], facebook: ['/facebook', 'url'],
  instagram: ['/instagram', 'url'], ig: ['/instagram', 'url'],
  tiktok: ['/tiktok', 'url'], tt: ['/tiktok', 'url'],
  twitter: ['/twitter', 'url'], tw: ['/twitter', 'url'],
  threads: ['/threads', 'url'], thread: ['/threads', 'url'], threaddl: ['/threads', 'url'],
  pinterest: ['/pinterest', 'url'], pin: ['/pinterest', 'url'],
  mediafire: ['/mediafire', 'url'], mediafiredl: ['/mediafire', 'url'], dlmediafire: ['/mediafire', 'url'],
  spotify: ['/spotify', 'url'], applemusic: ['/applemusic', 'url'],
  lyrics: ['/lyrics', 'query'], lyricsgoogle: ['/lyrics', 'query'], googlelyrics: ['/lyrics', 'query'],
  weather: ['/weather', 'city'], forecast: ['/weather', 'city'],
  country: ['/country', 'country'], countryinfo: ['/country', 'country'],
  translate: ['/translate', 'text'], translat: ['/translate', 'text'],
  short: ['/shorten', 'url'], tinyurl: ['/shorten', 'url'], acortar: ['/shorten', 'url'], corto: ['/shorten', 'url'],
  wikipedia: ['/wikipedia', 'query'], wiki: ['/wikipedia', 'query'],
  qrcode: ['/qr', 'text'], qr: ['/qr', 'text'],
  wallpaper: ['/wallpaper', 'query'], wp: ['/wallpaper', 'query'],
  joke: ['/joke', null],
  animeinfo: ['/anime', 'q'], mangainfo: ['/manga', 'q'], bookinfo: ['/books', 'query'],
  githubstalk: ['/githubinfo', 'username'], ghstalk: ['/githubinfo', 'username'],
  tiktokstalk: ['/ttinfo', 'username'], ttstalk: ['/ttinfo', 'username'],
  apk: ['/apkversions', 'package'], apkdl: ['/apkversions', 'package'], getapk: ['/apkversions', 'package'],
  apkdownload: ['/apkversions', 'package'], apkinfo: ['/apkversions', 'package'],
  ssweb: ['/screenshot', 'url'], ss: ['/screenshot', 'url'], sswebf: ['/screenshot', 'url'],
  iplookup: ['/ipinfo', 'ip'], whois: ['/whois', 'domain'], sslcheck: ['/ssl', 'domain'],
  age: ['/age', 'date'], color: ['/color', 'hex'], roman: ['/roman', 'value']
});

const MEDIA_KIND = new Map([
  ['/aiimage', 'image'], ['/nanoimage', 'image'], ['/maker', 'image'], ['/wallpaper', 'image'],
  ['/animal', 'image'], ['/meme', 'image'], ['/screenshot', 'image'], ['/qr', 'image']
]);
const VIDEO_PATHS = new Set([
  '/aivideo/status',
  '/aio', '/youtube', '/ytapi', '/facebook', '/instagram', '/tiktok', '/twitter', '/threads', '/pinterest',
  '/snapchat', '/bilibili', '/capcut', '/rednote', '/xhs', '/tgdl', '/anydrama', '/dramabox',
  '/dramaboxshare', '/dramafren', '/flextv', '/flickreels', '/goodshort', '/moboreels', '/reelshort',
  '/shortmax', '/moviebox/download', '/cinesubz/download'
]);
const AUDIO_PATHS = new Set(['/apple', '/applemusic', '/audiomack', '/spotify']);
const ROUTE_DEFAULT_PARAMS = Object.freeze({
  '/ai': 'prompt', '/aiimage': 'prompt', '/aivideo': 'prompt',
  '/facebook': 'url', '/instagram': 'url', '/tiktok': 'url', '/twitter': 'url', '/threads': 'url',
  '/pinterest': 'url', '/snapchat': 'url', '/bilibili': 'url', '/capcut': 'url', '/gdrive': 'url',
  '/mediafire': 'url', '/rednote': 'url', '/xhs': 'url', '/tgdl': 'url', '/youtube': 'url', '/ytapi': 'url',
  '/shorten': 'url', '/screenshot': 'url', '/screenrecord': 'url', '/cinesubz/download': 'url',
  '/weather': 'city', '/country': 'country', '/translate': 'text', '/tr2': 'text',
  '/wikipedia': 'query', '/books': 'query', '/anime': 'q', '/manga': 'q', '/lyrics': 'query', '/lyrics2': 'query',
  '/github': 'query', '/githubinfo': 'username', '/ttinfo': 'username', '/ytinfo': 'query', '/xinfo': 'username',
  '/snapinfo': 'username', '/pininfo': 'username', '/twitchinfo': 'username', '/tginfo': 'query',
  '/wachannel': 'url', '/ipinfo': 'ip', '/ipcheck': 'ip', '/dns': 'domain', '/whois': 'domain', '/ssl': 'domain',
  '/emailcheck': 'email', '/dictionary': 'word', '/roman': 'value', '/color': 'hex', '/qr': 'text',
  '/apkversions': 'package', '/shortmax': 'url', '/moviebox': 'query', '/cinesubz/search': 'query',
  '/tv': 'query', '/recipe': 'query', '/news': 'topic', '/prayertimes': 'city'
});

function routePath(input) {
  const raw = String(input || '').trim();
  const path = raw.startsWith('/') ? raw : `/${raw}`;
  return ROUTES.has(path) ? path : null;
}

function parseQueryArgs(args = [], defaultParam = '') {
  const params = {};
  const positional = [];
  let currentKey = '';
  for (const rawArg of args) {
    const arg = String(rawArg);
    const match = arg.match(/^--?([a-zA-Z][a-zA-Z0-9_-]*)=(.*)$/s) || arg.match(/^([a-zA-Z][a-zA-Z0-9_-]*)=(.*)$/s);
    if (match) {
      const key = match[1].replace(/-/g, '_');
      if (Object.prototype.hasOwnProperty.call(params, key)) throw new Error(`Parameter “${key}” was provided more than once.`);
      params[key] = match[2];
      currentKey = key;
    } else if (currentKey) {
      params[currentKey] += `${params[currentKey] ? ' ' : ''}${arg}`;
    } else {
      positional.push(arg);
    }
  }
  if (positional.length) {
    if (Object.keys(params).length || !defaultParam) {
      throw new Error('Use documented key=value arguments, for example: .paki /weather city=Durban');
    }
    params[defaultParam] = positional.join(' ');
  }
  validateParams(params);
  return params;
}

function validateParams(params) {
  const entries = Object.entries(params || {});
  if (entries.length > MAX_QUERY_KEYS) throw new Error(`Use no more than ${MAX_QUERY_KEYS} query parameters.`);
  for (const [key, value] of entries) {
    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(key)) throw new Error(`Invalid query parameter name: ${key}`);
    if (typeof value !== 'string' || value.length > MAX_QUERY_VALUE) throw new Error(`Keep each parameter value under ${MAX_QUERY_VALUE} characters.`);
    if (/\u0000/.test(value)) throw new Error('Query values cannot contain control characters.');
  }
  return params;
}

function validateKnownLimits(path, params) {
  const boundedInteger = (key, min, max) => {
    if (params[key] === undefined) return;
    const value = Number(params[key]);
    if (!Number.isInteger(value) || value < min || value > max) {
      throw new Error(`${key} must be a whole number from ${min} to ${max}.`);
    }
  };
  if (path === '/random') boundedInteger('count', 1, 5);
  if (path === '/screenrecord') boundedInteger('seconds', 1, 5);
  if (path === '/cinesubz/download') boundedInteger('max_episodes', 1, 5);
  if (path === '/moviebox/filter') boundedInteger('perPage', 1, 20);
  if (path === '/aivideo') {
    boundedInteger('duration', 4, 12);
    if (params.aspect_ratio && !['16:9', '9:16', '1:1'].includes(params.aspect_ratio)) {
      throw new Error('aspect_ratio must be 16:9, 9:16, or 1:1.');
    }
  }
}

function redact(value, key = '', depth = 0) {
  if (/token|secret|password|authorization|cookie|api.?key/i.test(key)) return '[redacted]';
  if (depth > 8) return '[nested data omitted]';
  if (Array.isArray(value)) return value.slice(0, 40).map(item => redact(item, '', depth + 1));
  if (value && typeof value === 'object') {
    const output = {};
    for (const [childKey, childValue] of Object.entries(value).slice(0, 80)) {
      output[childKey] = redact(childValue, childKey, depth + 1);
    }
    return output;
  }
  if (typeof value === 'string') return value.replace(/[\r\n\t]+/g, ' ').slice(0, 1200);
  return value;
}

function collectLinks(payload) {
  const found = [];
  const seen = new Set();
  const visit = (value, key = '', depth = 0) => {
    if (!value || depth > 7) return;
    if (Array.isArray(value)) return value.slice(0, 25).forEach(item => visit(item, key, depth + 1));
    if (typeof value !== 'object') return;
    for (const [childKey, childValue] of Object.entries(value)) {
      if (typeof childValue === 'string' && /^https:\/\//i.test(childValue) && /(url|link|image|photo|video|audio|download|media|file|stream|poster|cover)/i.test(childKey)) {
        if (!seen.has(childValue)) { seen.add(childValue); found.push({ key: childKey, url: childValue }); }
      } else if (childValue && typeof childValue === 'object') visit(childValue, childKey, depth + 1);
    }
  };
  visit(payload);
  return found.slice(0, 12);
}

function mediaTypeFor(path, links) {
  const isMediaRoute = MEDIA_KIND.has(path) || VIDEO_PATHS.has(path) || AUDIO_PATHS.has(path);
  if (!isMediaRoute) return '';
  const keys = links.map(link => String(link.key || '').toLowerCase());
  if (keys.some(key => /image|photo|poster|cover|thumbnail/.test(key)) && !keys.some(key => /video|stream/.test(key))) return 'image';
  if (keys.some(key => /audio|music|song/.test(key))) return 'audio';
  if (keys.some(key => /video|stream/.test(key))) return 'video';
  const kind = MEDIA_KIND.get(path);
  if (kind) return kind;
  if (AUDIO_PATHS.has(path)) return 'audio';
  if (VIDEO_PATHS.has(path)) return 'video';
  return '';
}

function pickMediaLink(path, links) {
  if (!links.length) return null;
  const type = mediaTypeFor(path, links);
  const typePattern = type === 'image' ? /image|photo|poster|cover|thumbnail/i
    : type === 'audio' ? /audio|music|song/i
      : type === 'video' ? /video|stream|download|media|file/i : /$a/;
  const matching = links.find(link => typePattern.test(link.key));
  if (matching) return matching;
  const likely = links.find(link => /url|link|download|media|file|stream/i.test(link.key));
  if (likely && (MEDIA_KIND.has(path) || VIDEO_PATHS.has(path) || AUDIO_PATHS.has(path))) return likely;
  return MEDIA_KIND.has(path) || VIDEO_PATHS.has(path) || AUDIO_PATHS.has(path) ? links[0] : null;
}

function requesterKey(ctx) {
  return String(ctx.senderNumber || ctx.sender || ctx.from || 'unknown');
}

function apiErrorText(error) {
  if (error?.code === 'PAKIDEV_API_KEY_MISSING') return 'Add PAKIDEV_API_KEY in your hosting environment variables, or in your ignored local .env file.';
  const status = Number(error?.response?.status);
  if (status === 401 || status === 403) return 'Pakidev rejected the configured API key. Check that it is active.';
  if (status === 429) return 'Pakidev rate limit reached. Try again later.';
  return String(error?.response?.data?.message || error?.response?.data?.error || error?.message || 'Request failed.')
    .replace(/[\r\n]+/g, ' ').slice(0, 240);
}

async function sendPayload(ctx, path, payload) {
  const { socket, from, msg, footer } = ctx;
  const links = collectLinks(payload);
  const mediaLink = pickMediaLink(path, links);
  const mediaType = mediaTypeFor(path, links);
  if (mediaLink && mediaType) {
    const caption = redDragon('PAKIDEV RESULT', [ROUTES.get(path)?.purpose || path, 'Open or save the returned media below.'], footer);
    const content = mediaType === 'image'
      ? { image: { url: mediaLink.url }, caption }
      : mediaType === 'audio'
        ? { audio: { url: mediaLink.url }, mimetype: 'audio/mpeg', ptt: false }
        : { video: { url: mediaLink.url }, mimetype: 'video/mp4', caption };
    try {
      await socket.sendMessage(from, content, { quoted: msg });
      return;
    } catch (error) {
      console.warn('[Pakidev] Media delivery failed; returning the link:', error.message);
    }
  }

  const safePayload = redact(payload);
  let rendered;
  if (typeof safePayload === 'string') rendered = safePayload;
  else {
    try { rendered = JSON.stringify(safePayload, null, 2); }
    catch (_) { rendered = String(safePayload); }
  }
  if (links.length && !links.some(link => rendered.includes(link.url))) {
    rendered += `\n\nLinks:\n${links.map(link => link.url).join('\n')}`;
  }
  rendered = String(rendered || 'Pakidev returned an empty response.').slice(0, MAX_REPLY_LENGTH);
  await socket.sendMessage(from, {
    text: redDragon('PAKIDEV RESULT', [ROUTES.get(path)?.purpose || path, rendered], footer).slice(0, 3900)
  }, { quoted: msg });
}

async function runRoute(ctx, path, params = {}) {
  const { socket, from, msg, footer } = ctx;
  if (!ROUTES.has(path)) {
    await socket.sendMessage(from, { text: redDragon('PAKIDEV TOOL', ['That route is not enabled. Run .pakihelp to see the safe route list.'], footer) }, { quoted: msg });
    return true;
  }
  const userKey = `${requesterKey(ctx)}:${path}`;
  const last = recentRequests.get(userKey) || 0;
  if (Date.now() - last < RATE_LIMIT_MS) {
    await socket.sendMessage(from, { text: redDragon('PAKIDEV TOOL', ['Please wait a few seconds before calling this route again.'], footer) }, { quoted: msg });
    return true;
  }
  recentRequests.set(userKey, Date.now());
  if (recentRequests.size > 5000) {
    const cutoff = Date.now() - 60 * 60 * 1000;
    for (const [key, time] of recentRequests) if (time < cutoff) recentRequests.delete(key);
  }
  try {
    validateKnownLimits(path, params);
    const payload = await requestPakidev(path, params);
    await sendPayload(ctx, path, payload);
  } catch (error) {
    console.error(`[Pakidev ${path}]`, error.message);
    await socket.sendMessage(from, { text: redDragon('PAKIDEV REQUEST FAILED', [apiErrorText(error)], footer) }, { quoted: msg });
  }
  return true;
}

async function runGenericCommand(ctx) {
  const { args = [], socket, from, msg, footer } = ctx;
  const input = Array.isArray(args) ? [...args] : String(args || '').trim().split(/\s+/).filter(Boolean);
  const first = String(input.shift() || '').toLowerCase();
  if (!first || first === 'help' || first === 'list') return sendHelp(ctx, input[0]);
  const path = routePath(first);
  if (!path) {
    await socket.sendMessage(from, { text: redDragon('PAKIDEV TOOL', [`Unknown or restricted route: ${first}`, 'Run .pakihelp to list enabled routes.'], footer) }, { quoted: msg });
    return;
  }
  let params;
  try {
    params = parseQueryArgs(input, ROUTE_DEFAULT_PARAMS[path] || '');
  } catch (error) {
    await socket.sendMessage(from, { text: redDragon('PAKIDEV TOOL', [error.message, 'Example: .paki /translate text=Hello to=si from=en'], footer) }, { quoted: msg });
    return;
  }
  return runRoute(ctx, path, params);
}

async function sendHelp(ctx, requestedCategory = '') {
  const { socket, from, msg, footer } = ctx;
  const categories = [...new Set(routesData.routes.map(route => route.category))];
  const normalized = String(requestedCategory || '').trim().toLowerCase();
  const selected = normalized
    ? categories.filter(category => category.toLowerCase().includes(normalized))
    : categories;
  if (normalized && !selected.length) {
    await socket.sendMessage(from, { text: redDragon('PAKIDEV TOOLS', ['No matching category. Use .pakihelp for all categories.'], footer) }, { quoted: msg });
    return;
  }
  const lines = selected.map(category => {
    const names = routesData.routes.filter(route => route.category === category).map(route => route.path).join(', ');
    return `${category}: ${names}`;
  });
  const pages = [];
  let page = '';
  for (const line of lines) {
    if ((page + '\n' + line).length > 3000) { pages.push(page); page = ''; }
    page += `${page ? '\n' : ''}${line}`;
  }
  if (page) pages.push(page);
  const intro = `Enabled safe GET routes: ${ROUTES.size}. Use .paki <route> key=value [key=value ...]. For routes with a simple common input, .paki <route> <value> may also work. API docs: https://api.pakidev.com/docs. Routes with unclear parameter names need explicit key=value arguments.`;
  for (let index = 0; index < pages.length; index += 1) {
    await socket.sendMessage(from, { text: redDragon(index ? `PAKIDEV TOOLS (${index + 1}/${pages.length})` : 'PAKIDEV TOOLS', [index ? pages[index] : `${intro}\n\n${pages[index]}`], footer) }, { quoted: msg });
  }
}

function paramsForMappedCommand(command, args = []) {
  const mapping = COMMAND_ROUTES[String(command || '').toLowerCase()];
  if (!mapping) return null;
  const [path, defaultParam] = mapping;
  const parts = Array.isArray(args) ? args.map(String) : [String(args || '')];
  const explicit = parts.some(part => /^(?:--)?[a-zA-Z][a-zA-Z0-9_-]*=/.test(part));
  if (explicit) return { path, params: parseQueryArgs(parts, '') };
  const raw = parts.join(' ').trim();
  if (!defaultParam) return { path, params: {} };
  if (!raw) return { path, params: {} };
  if (defaultParam === 'url' && !/^https?:\/\//i.test(raw)) throw new Error('Use a complete http or https URL.');
  return { path, params: { [defaultParam]: raw } };
}

async function runMappedCommand(ctx) {
  const command = String(ctx.command || '').toLowerCase();
  if (!COMMAND_ROUTES[command] || !getApiKey()) return false;
  let mapped;
  try { mapped = paramsForMappedCommand(command, ctx.args || []); }
  catch (error) {
    await ctx.socket.sendMessage(ctx.from, { text: redDragon('PAKIDEV TOOL', [error.message], ctx.footer) }, { quoted: ctx.msg });
    return true;
  }
  await runRoute(ctx, mapped.path, mapped.params);
  return true;
}

module.exports = {
  ROUTES,
  COMMAND_ROUTES,
  routePath,
  parseQueryArgs,
  validateKnownLimits,
  redact,
  collectLinks,
  paramsForMappedCommand,
  runRoute,
  ROUTE_DEFAULT_PARAMS,
  runGenericCommand,
  runMappedCommand,
  sendHelp
};
