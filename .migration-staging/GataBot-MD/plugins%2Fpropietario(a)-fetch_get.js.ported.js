'use strict';

const dns = require('node:dns').promises;
const net = require('node:net');
const { redDragon } = require('../lib/response-style');

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_TEXT_CHARS = 65_536;
const TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 3;

function isPublicAddress(address) {
  const version = net.isIP(address);
  if (version === 4) {
    const octets = address.split('.').map(Number);
    const [a, b, c] = octets;
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)))) return false;
    if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) return false;
    if (a === 203 && b === 0 && c === 113) return false;
    return true;
  }
  if (version === 6) {
    // Only allow globally-routable IPv6 unicast space (2000::/3).
    return /^[23][0-9a-f]{3}:/i.test(address);
  }
  return false;
}

async function validatePublicUrl(input) {
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new Error('That URL is not valid.');
  }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Only HTTP and HTTPS URLs are supported.');
  if (url.username || url.password) throw new Error('URLs containing embedded credentials are not allowed.');

  const hostname = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local')) {
    throw new Error('Local and private-network destinations are not allowed.');
  }
  const addresses = net.isIP(hostname)
    ? [hostname]
    : (await dns.lookup(hostname, { all: true, verbatim: true })).map(record => record.address);
  if (!addresses.length || addresses.some(address => !isPublicAddress(address))) {
    throw new Error('Local and private-network destinations are not allowed.');
  }
  return url;
}

async function fetchBounded(urlText) {
  let url = await validatePublicUrl(urlText);
  for (let redirects = 0; ; redirects += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: { 'user-agent': 'RedDragonBot/1.0 (owner fetch command)' }
      });

      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        await response.body?.cancel();
        if (!location || redirects >= MAX_REDIRECTS) throw new Error('Too many or invalid redirects.');
        url = await validatePublicUrl(new URL(location, url).toString());
        continue;
      }

      const declaredLength = Number(response.headers.get('content-length'));
      if (Number.isFinite(declaredLength) && declaredLength > MAX_BYTES) {
        await response.body?.cancel();
        throw new Error(`The response exceeds the ${MAX_BYTES / (1024 * 1024)} MB size limit.`);
      }
      if (!response.body) throw new Error('The remote server returned an empty response.');

      const reader = response.body.getReader();
      const chunks = [];
      let total = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > MAX_BYTES) {
            await reader.cancel();
            throw new Error(`The response exceeds the ${MAX_BYTES / (1024 * 1024)} MB size limit.`);
          }
          chunks.push(Buffer.from(value));
        }
      } finally {
        reader.releaseLock();
      }
      return { response, data: Buffer.concat(chunks, total), url };
    } finally {
      clearTimeout(timer);
    }
  }
}

function safeFileName(url) {
  const candidate = decodeURIComponent(url.pathname.split('/').pop() || 'download').replace(/[\\/:*?"<>|\r\n]/g, '_');
  return candidate.slice(0, 100) || 'download';
}

module.exports = {
  commands: ['fetch', 'get'],
  async run(ctx) {
    const { socket, from, msg, args = [], prefix = '.', footer = '', isOwner } = ctx;
    const reply = async (title, lines) => socket.sendMessage(
      from,
      { text: redDragon(title, lines, footer) },
      { quoted: msg }
    );

    if (!isOwner) {
      await reply('OWNER ONLY', ['This command is restricted to the bot owner.']);
      return;
    }

    const input = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
    if (!input) {
      await reply('FETCH', [`Usage: ${prefix}fetch <URL>`, 'Example: https://example.com']);
      return;
    }

    try {
      const { response, data, url } = await fetchBounded(input);
      const contentType = (response.headers.get('content-type') || 'application/octet-stream').toLowerCase();
      if (/text\//.test(contentType) || /(?:json|xml|javascript|\+json|\+xml)/.test(contentType)) {
        let text = data.toString('utf8');
        if (/json/.test(contentType)) {
          try {
            text = JSON.stringify(JSON.parse(text), null, 2);
          } catch {
            // Preserve non-JSON text returned with a JSON content type.
          }
        }
        await reply('FETCH RESULT', [
          `HTTP ${response.status} · ${url.hostname}`,
          text.slice(0, MAX_TEXT_CHARS) || '(empty response)',
          text.length > MAX_TEXT_CHARS ? '[Output truncated]' : ''
        ]);
        return;
      }

      await socket.sendMessage(from, {
        document: data,
        mimetype: contentType.split(';')[0] || 'application/octet-stream',
        fileName: safeFileName(url),
        caption: redDragon('FETCH RESULT', [`HTTP ${response.status} · ${url.hostname}`], footer)
      }, { quoted: msg });
    } catch (error) {
      const message = error?.name === 'AbortError'
        ? 'The request timed out.'
        : (error?.message || 'The request failed.');
      await reply('FETCH FAILED', [message]);
    }
  }
};
