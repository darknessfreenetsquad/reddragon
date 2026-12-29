'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

function parseHttpUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

async function shortenUrl(url) {
  const { data } = await axios.get('https://tinyurl.com/api-create.php', {
    params: { url: url.href },
    timeout: 15000,
    responseType: 'text'
  });

  const result = String(data || '').trim();
  let shortened;
  try {
    shortened = new URL(result);
  } catch {
    throw new Error('The URL shortener returned an invalid response.');
  }

  if (shortened.protocol !== 'https:' || shortened.hostname.toLowerCase() !== 'tinyurl.com' || shortened.pathname.length < 2) {
    throw new Error('The URL shortener returned an invalid response.');
  }
  return shortened.href;
}

module.exports = {
  commands: ['tinyurl', 'short', 'acortar', 'corto'],
  async run(ctx) {
    const { socket, from, msg, args, prefix = '.', footer } = ctx || {};
    if (!socket || !from || !msg) return;

    const input = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
    const url = parseHttpUrl(input);
    if (!url || input.length > 2048) {
      await socket.sendMessage(from, {
        text: redDragon('URL SHORTENER', [
          'Provide a valid HTTP or HTTPS URL (maximum 2,048 characters).',
          `Usage: ${prefix}tinyurl https://example.com`
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const shortened = await shortenUrl(url);
      await socket.sendMessage(from, {
        text: redDragon('URL SHORTENER', [
          `Original: ${url.href}`,
          `Short URL: ${shortened}`
        ], footer)
      }, { quoted: msg });
    } catch {
      await socket.sendMessage(from, {
        text: redDragon('URL SHORTENER', [
          'Could not shorten this URL right now. Please try again later.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
