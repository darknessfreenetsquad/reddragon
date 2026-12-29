'use strict';

const https = require('node:https');
const { redDragon } = require('../lib/response-style');

const MAX_QUERY_LENGTH = 200;
const MAX_RESPONSE_BYTES = 1_000_000;
const MAX_RESULTS = 5;
const MAX_MESSAGE_LENGTH = 4_500;

function decodeHtml(value) {
  return String(value || '')
    .replace(/&#(x[\da-f]+|\d+);/gi, (_, code) => {
      const number = code[0].toLowerCase() === 'x'
        ? Number.parseInt(code.slice(1), 16)
        : Number.parseInt(code, 10);
      return Number.isFinite(number) && number >= 0 && number <= 0x10ffff
        ? String.fromCodePoint(number)
        : '';
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&');
}

function plainText(value) {
  return decodeHtml(value.replace(/<[^>]*>/g, ' '))
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getResultUrl(anchor) {
  const match = anchor.match(/\bhref\s*=\s*(["'])(.*?)\1/i);
  if (!match) return null;

  let href = decodeHtml(match[2]);
  if (href.startsWith('/url?')) {
    const wrapped = new URL(href, 'https://www.google.com');
    href = wrapped.searchParams.get('q') || wrapped.searchParams.get('url') || '';
  }

  try {
    const parsed = new URL(href);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    if (/(^|\.)google\.[a-z.]+$/i.test(parsed.hostname)) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

function parseResults(html) {
  const results = [];
  const headings = /<h3\b[^>]*>([\s\S]*?)<\/h3>/gi;
  let heading;

  while ((heading = headings.exec(html)) && results.length < MAX_RESULTS) {
    const anchorStart = html.lastIndexOf('<a', heading.index);
    const anchorEnd = html.indexOf('>', anchorStart);
    if (anchorStart < 0 || anchorEnd < 0 || anchorEnd > heading.index) continue;

    const link = getResultUrl(html.slice(anchorStart, anchorEnd + 1));
    const title = plainText(heading[1]);
    if (!link || !title) continue;

    const sectionEnd = html.indexOf('<h3', headings.lastIndex);
    const section = html.slice(heading.index + heading[0].length,
      sectionEnd < 0 ? heading.index + 8_000 : sectionEnd);
    const snippetMatch = section.match(
      /<div\b[^>]*class=["'][^"']*(?:VwiC3b|IsZvec)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i
    );
    const snippet = snippetMatch ? plainText(snippetMatch[1]) : '';
    results.push({ title, link, snippet });
  }

  return results;
}

function requestGoogle(query) {
  const url = new URL('https://www.google.com/search');
  url.searchParams.set('q', query);
  url.searchParams.set('hl', 'en');
  url.searchParams.set('num', String(MAX_RESULTS));

  return new Promise((resolve, reject) => {
    const request = https.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; RedDragonBot/1.0)',
        Accept: 'text/html'
      },
      timeout: 10_000
    }, response => {
      if (response.statusCode < 200 || response.statusCode >= 300) {
        response.resume();
        reject(new Error(`Google returned HTTP ${response.statusCode || 'error'}`));
        return;
      }

      let body = '';
      let size = 0;
      response.setEncoding('utf8');
      response.on('data', chunk => {
        size += Buffer.byteLength(chunk);
        if (size > MAX_RESPONSE_BYTES) {
          request.destroy(new Error('Google response exceeded the size limit'));
          return;
        }
        body += chunk;
      });
      response.on('end', () => resolve(body));
    });

    request.on('timeout', () => request.destroy(new Error('Google search timed out')));
    request.on('error', reject);
  });
}

function formatResults(query, results) {
  const lines = [`Search: ${query}`, ''];
  for (const [index, result] of results.entries()) {
    lines.push(`${index + 1}. *${result.title}*`, result.link);
    if (result.snippet) lines.push(result.snippet);
    lines.push('');
  }
  lines.push('Results are provided by Google Search.');

  let message = redDragon('Google search results', lines);
  if (message.length > MAX_MESSAGE_LENGTH) {
    message = `${message.slice(0, MAX_MESSAGE_LENGTH - 20)}\n… (truncated)`;
  }
  return message;
}

module.exports = {
  commands: ['google', 'googlef'],

  async run(ctx) {
    const query = Array.isArray(ctx.args) ? ctx.args.join(' ').trim() : '';
    const prefix = ctx.prefix || '.';
    const invokedCommand = ctx.command || 'google';

    if (!query) {
      const message = redDragon('Google search', [
        `Usage: ${prefix}${invokedCommand} <search terms>`,
        `Example: ${prefix}${invokedCommand} cats`
      ]);
      await ctx.socket.sendMessage(ctx.from, { text: message }, { quoted: ctx.msg });
      return;
    }

    if (query.length > MAX_QUERY_LENGTH) {
      const message = redDragon('Google search', [
        `Search terms must be ${MAX_QUERY_LENGTH} characters or fewer.`
      ]);
      await ctx.socket.sendMessage(ctx.from, { text: message }, { quoted: ctx.msg });
      return;
    }

    try {
      const html = await requestGoogle(query);
      const results = parseResults(html);
      const message = results.length
        ? formatResults(query, results)
        : redDragon('Google search', [
          `No readable results were found for: ${query}`,
          'Google may have returned a consent or anti-automation page. Try again later.'
        ]);
      await ctx.socket.sendMessage(ctx.from, { text: message }, { quoted: ctx.msg });
    } catch {
      const message = redDragon('Google search', [
        'The search could not be completed. Please try again later.'
      ]);
      await ctx.socket.sendMessage(ctx.from, { text: message }, { quoted: ctx.msg });
    }
  }
};
