'use strict';

// Created/adapted by Bruno Sobrino: https://github.com/BrunoSobrino
// Migrated from GataBot-MD's Cuevana/Pelisplus title search plugin.

const axios = require('axios');
const cheerio = require('cheerio');
const { redDragon } = require('../lib/response-style');

const MAX_QUERY_LENGTH = 120;
const MAX_RESULTS = 5;
const REQUEST_TIMEOUT_MS = 8000;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const CUEVANA_ROOT = 'cuevana3.mu';
const PELISPLUS_ROOT = 'pelisplushd.cx';

function cleanText(value, max = 160) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function safeResultLink(value, baseUrl, allowedRoot) {
  if (!value) return '';

  try {
    const url = new URL(value, baseUrl);
    const hostname = url.hostname.toLowerCase();
    const isAllowedHost = hostname === allowedRoot || hostname.endsWith(`.${allowedRoot}`);
    if (!isAllowedHost || !['http:', 'https:'].includes(url.protocol)) return '';
    url.protocol = 'https:';
    return url.toString();
  } catch {
    return '';
  }
}

async function loadPage(url, params) {
  const response = await axios.get(url, {
    params,
    timeout: REQUEST_TIMEOUT_MS,
    maxContentLength: MAX_RESPONSE_BYTES,
    maxBodyLength: MAX_RESPONSE_BYTES,
    maxRedirects: 3,
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RedDragonMovieSearch/1.0)' }
  });
  return cheerio.load(response.data);
}

async function searchCuevana(query) {
  const baseUrl = `https://${CUEVANA_ROOT}/page/1/`;
  const $ = await loadPage(baseUrl, { s: query });
  const results = [];

  $('.results-post > article').each((_, element) => {
    if (results.length >= MAX_RESULTS) return;
    const article = $(element);
    const title = cleanText(article.find('header > h2').text(), 120);
    const link = safeResultLink(article.find('.lnk-blk').attr('href'), baseUrl, CUEVANA_ROOT);
    if (title && link) results.push({ title, link });
  });

  return results;
}

async function searchPelisplus(query) {
  const baseUrl = `https://${PELISPLUS_ROOT}/search/`;
  const $ = await loadPage(baseUrl, { s: query, page: 1 });
  const results = [];

  $("a[class^='Posters']").each((_, element) => {
    if (results.length >= MAX_RESULTS) return;
    const anchor = $(element);
    const title = cleanText(anchor.find('.listing-content > p').text(), 120);
    const link = safeResultLink(anchor.attr('href'), baseUrl, PELISPLUS_ROOT);
    if (title && link) results.push({ title, link });
  });

  return results;
}

module.exports = {
  commands: ['cuevana', 'pelisplus'],

  async run(ctx) {
    const { socket, from, msg, args, prefix, footer } = ctx;
    const query = cleanText(Array.isArray(args) ? args.join(' ') : '', MAX_QUERY_LENGTH);

    if (!query) {
      const commandPrefix = prefix || '.';
      await socket.sendMessage(from, {
        text: redDragon('MOVIE SITE SEARCH', [
          `Usage: ${commandPrefix}cuevana <title>`,
          `Alternative: ${commandPrefix}pelisplus <title>`
        ], footer)
      }, { quoted: msg });
      return;
    }

    let results;
    let source;

    try {
      try {
        results = await searchCuevana(query);
        source = 'Cuevana';
      } catch {
        results = await searchPelisplus(query);
        source = 'Pelisplus';
      }

      if (!results.length) {
        await socket.sendMessage(from, {
          text: redDragon('MOVIE SITE SEARCH', [`No results found for “${query}”.`], footer)
        }, { quoted: msg });
        return;
      }

      const lines = [`Search source: ${source}`];
      results.forEach((result, index) => {
        lines.push(`${index + 1}. *${result.title}*\n${result.link}`);
      });
      lines.push('These are third-party catalog links; no media files are downloaded or sent.');

      await socket.sendMessage(from, {
        text: redDragon('MOVIE SITE SEARCH RESULTS', lines, footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('movie site search error:', error.stack || error);
      await socket.sendMessage(from, {
        text: redDragon('MOVIE SITE SEARCH FAILED', [
          'The external catalog could not be reached. Please try again later.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
