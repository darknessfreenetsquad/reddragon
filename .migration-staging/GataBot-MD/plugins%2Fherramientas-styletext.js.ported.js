'use strict';

const cheerio = require('cheerio');
const { redDragon } = require('../../lib/response-style');

const CONVERTER_URL = 'https://qaz.wtf/u/convert.cgi';
const MAX_INPUT_LENGTH = 400;
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_OUTPUT_LENGTH = 24_000;

function unwrapMessage(message) {
  let content = message || {};
  for (let depth = 0; depth < 5; depth++) {
    const wrapped = content.ephemeralMessage?.message ||
      content.viewOnceMessage?.message ||
      content.viewOnceMessageV2?.message ||
      content.documentWithCaptionMessage?.message;
    if (!wrapped) break;
    content = wrapped;
  }
  return content;
}

function extractMessageText(message) {
  const content = unwrapMessage(message);
  return content.conversation ||
    content.extendedTextMessage?.text ||
    content.imageMessage?.caption ||
    content.videoMessage?.caption ||
    content.documentMessage?.caption ||
    '';
}

function getQuotedText(msg) {
  const content = unwrapMessage(msg?.message);
  const contextInfo = Object.values(content).find(value => value && typeof value === 'object' && value.contextInfo)?.contextInfo;
  return extractMessageText(contextInfo?.quotedMessage);
}

async function convertText(input) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const url = `${CONVERTER_URL}?text=${encodeURIComponent(input)}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: { accept: 'text/html' },
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`The conversion service returned HTTP ${response.status}.`);

    const html = await response.text();
    if (html.length > 2_000_000) throw new Error('The conversion service returned an unexpectedly large response.');

    const $ = cheerio.load(html);
    const rows = $('table').first().find('tr');
    const styles = [];
    const occurrences = new Map();
    rows.each((_, row) => {
      const name = $(row).find('.aname').first().text().trim();
      const value = $(row).children().eq(1).text().replace(/^\n|\n$/g, '');
      if (!name || !value) return;
      const count = (occurrences.get(name) || 0) + 1;
      occurrences.set(name, count);
      styles.push([count > 1 ? `${name} Reversed` : name, value]);
    });
    if (!styles.length) throw new Error('The conversion service did not return any text styles.');
    return styles;
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = {
  commands: ['style2', 'styletext2'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    let input = args.join(' ').trim();
    if (!input) input = getQuotedText(msg).trim();

    if (!input) {
      await socket.sendMessage(from, {
        text: redDragon('TEXT STYLES', [
          'Usage: .style2 <text> or reply to a text message with .style2.',
          'The supplied text is sent to qaz.wtf, an external conversion service.'
        ], footer)
      }, { quoted: msg });
      return;
    }
    if (input.length > MAX_INPUT_LENGTH) {
      await socket.sendMessage(from, {
        text: redDragon('TEXT STYLES', [`Please keep the input to ${MAX_INPUT_LENGTH} characters or fewer.`], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const styles = await convertText(input);
      let output = styles.map(([name, value]) => `*${name}*\n${value}`).join('\n\n');
      if (output.length > MAX_OUTPUT_LENGTH) output = `${output.slice(0, MAX_OUTPUT_LENGTH - 24)}\n\n[Output shortened.]`;
      await socket.sendMessage(from, {
        text: redDragon('TEXT STYLES • EXTERNAL SERVICE', [
          'The supplied text was processed by qaz.wtf.',
          output
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      const message = error.name === 'AbortError'
        ? 'The conversion service timed out. Please try again later.'
        : (error.message || 'The conversion service is unavailable.');
      await socket.sendMessage(from, {
        text: redDragon('TEXT STYLES ERROR', [message], footer)
      }, { quoted: msg });
    }
  }
};
