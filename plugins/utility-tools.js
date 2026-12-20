'use strict';
const crypto = require('crypto');
const { redDragon } = require('../lib/response-style');
const QUOTES = [
  'Small progress is still progress. Keep moving.',
  'Your next chapter is not limited by your last mistake.',
  'Discipline carries you when motivation takes a day off.',
  'Start with what you have. Improve it as you go.',
  'A difficult road can still lead somewhere worthwhile.',
  'Consistency turns ordinary effort into remarkable results.',
  'Do not wait for perfect conditions. Make a useful start.',
  'Learn, adapt, and take the next step.'
];
function rot13(value) {
  return value.replace(/[a-zA-Z]/g, char => {
    const base = char <= 'Z' ? 65 : 97;
    return String.fromCharCode((char.charCodeAt(0) - base + 13) % 26 + base);
  });
}
function parseColor(input) {
  let r, g, b, hex;
  const raw = input.trim();
  const hx = raw.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  const rgb = raw.match(/^rgb\s*\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i);
  if (hx) {
    let v = hx[1];
    if (v.length === 3) v = v.split('').map(c => c + c).join('');
    hex = '#' + v.toUpperCase();
    r = parseInt(v.slice(0, 2), 16); g = parseInt(v.slice(2, 4), 16); b = parseInt(v.slice(4, 6), 16);
  } else if (rgb) {
    [r, g, b] = rgb.slice(1).map(Number);
    if ([r, g, b].some(n => n > 255)) throw new Error('RGB values must be from 0 to 255.');
    hex = '#' + [r, g, b].map(n => n.toString(16).padStart(2, '0')).join('').toUpperCase();
  } else throw new Error('Use HEX (#12ABEF) or RGB (rgb(18,171,239)).');
  const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255, d = max - min;
  let h = 0;
  if (d) h = 60 * (max === r / 255 ? (((g - b) / 255 / d) % 6) : max === g / 255 ? ((b - r) / 255 / d + 2) : ((r - g) / 255 / d + 4));
  if (h < 0) h += 360;
  const l = (max + min) / 2, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  return { hex, rgb: 'rgb(' + r + ', ' + g + ', ' + b + ')', hsl: 'hsl(' + Math.round(h) + ', ' + Math.round(s * 100) + '%, ' + Math.round(l * 100) + '%)' };
}
function getPercentage(args) {
  const raw = args.join(' ').trim();
  let m = raw.match(/^(-?\d+(?:\.\d+)?)\s*%\s*of\s*(-?\d+(?:\.\d+)?)$/i);
  if (m) return { label: m[1] + '% of ' + m[2], value: Number(m[1]) / 100 * Number(m[2]) };
  m = raw.match(/^of\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)$/i);
  if (m) return { label: m[1] + ' is what % of ' + m[2], value: Number(m[2]) ? Number(m[1]) / Number(m[2]) * 100 : null, divide: true };
  m = raw.match(/^(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)$/);
  if (m) return { label: m[1] + '% of ' + m[2], value: Number(m[1]) / 100 * Number(m[2]) };
  throw new Error('Use: .percentage 15% of 200, or .percentage of 30 150');
}
module.exports = {
  commands: ['json','urlencode','rot13','binary','timestamp','percentage','wordcount','color','random','quote'],
  async run(ctx) {
    const { socket, from, msg, command, args = [], footer, prefix = '.' } = ctx;
    const raw = args.join(' ').trim();
    const send = (title, lines) => socket.sendMessage(from, { text: redDragon(title, lines, footer) }, { quoted: msg });
    try {
      if (command === 'json') {
        if (!raw) return send('JSON FORMATTER', ['Usage: ' + prefix + 'json <JSON text>', 'Example: ' + prefix + 'json {"name":"RedDragon","active":true}']);
        const pretty = JSON.stringify(JSON.parse(raw), null, 2);
        if (pretty.length > 3500) return send('JSON VALID', ['Valid JSON, too large to display.', 'Characters: ' + pretty.length]);
        return socket.sendMessage(from, { text: 'Formatted JSON:\n' + pretty }, { quoted: msg });
      }
      if (command === 'urlencode') {
        const mode = (args[0] || '').toLowerCase(), value = args.slice(1).join(' ');
        if (!['encode','decode'].includes(mode) || !value) return send('URL ENCODER', ['Usage: ' + prefix + 'urlencode encode <text>', prefix + 'urlencode decode <encoded text>']);
        return send('URL ' + mode.toUpperCase(), [mode === 'encode' ? encodeURIComponent(value) : decodeURIComponent(value)]);
      }
      if (command === 'rot13') {
        if (!raw) return send('ROT13 TOOL', ['Usage: ' + prefix + 'rot13 <text>']);
        return send('ROT13 RESULT', [rot13(raw), 'Run it again to reverse the result.']);
      }
      if (command === 'binary') {
        const mode = (args[0] || '').toLowerCase(), value = args.slice(1).join(' ');
        if (!['encode','decode'].includes(mode) || !value) return send('BINARY CONVERTER', ['Usage: ' + prefix + 'binary encode <text>', prefix + 'binary decode <8-bit groups>']);
        let result;
        if (mode === 'encode') result = Array.from(Buffer.from(value, 'utf8')).map(n => n.toString(2).padStart(8, '0')).join(' ');
        else {
          const parts = value.trim().split(/\s+/);
          if (!parts.length || parts.some(p => !/^[01]{8}$/.test(p))) throw new Error('Binary must use 8-bit groups separated by spaces.');
          result = Buffer.from(parts.map(p => parseInt(p, 2))).toString('utf8');
        }
        if (result.length > 3500) return send('BINARY RESULT', ['Result is too long to display.']);
        return send('BINARY ' + mode.toUpperCase(), [result]);
      }
      if (command === 'timestamp') {
        if (!/^\d{9,16}$/.test(raw)) return send('TIMESTAMP CONVERTER', ['Usage: ' + prefix + 'timestamp <Unix timestamp>', 'Accepts seconds or milliseconds.']);
        const date = new Date(raw.length > 10 ? Number(raw) : Number(raw) * 1000);
        if (!Number.isFinite(date.getTime())) throw new Error('Timestamp is outside the supported date range.');
        return send('TIMESTAMP RESULT', ['UTC: ' + date.toUTCString(), 'ISO: ' + date.toISOString(), 'Milliseconds: ' + date.getTime()]);
      }
      if (command === 'percentage') {
        const p = getPercentage(args);
        if (p.value === null) throw new Error('Cannot calculate a percentage with zero as the total.');
        if (!Number.isFinite(p.value)) throw new Error('Numbers are too large.');
        const answer = p.divide ? p.value.toFixed(4).replace(/\.?0+$/, '') + '%' : String(Number(p.value.toPrecision(12)));
        return send('PERCENTAGE CALCULATOR', [p.label, 'Answer: ' + answer]);
      }
      if (command === 'wordcount') {
        if (!raw) return send('WORD COUNTER', ['Usage: ' + prefix + 'wordcount <text>']);
        const words = raw.match(/\S+/g) || [], sentences = raw.split(/[.!?]+/).filter(x => x.trim()).length;
        return send('TEXT STATISTICS', ['Words: ' + words.length, 'Characters: ' + raw.length, 'Characters (no spaces): ' + raw.replace(/\s/g, '').length, 'Sentences: ' + sentences, 'Lines: ' + raw.split(/\r\n|\r|\n/).length]);
      }
      if (command === 'color') {
        if (!raw) return send('COLOR CONVERTER', ['Usage: ' + prefix + 'color <HEX or RGB>', 'Examples: .color #12ABEF | .color rgb(18,171,239)']);
        const c = parseColor(raw);
        return send('COLOR DETAILS', ['HEX: ' + c.hex, 'RGB: ' + c.rgb, 'HSL: ' + c.hsl]);
      }
      if (command === 'random') {
        const min = Number(args[0]), max = Number(args[1]);
        if (args.length !== 2 || !Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min > max || max >= Number.MAX_SAFE_INTEGER || max - min >= 2 ** 48) return send('RANDOM NUMBER', ['Usage: ' + prefix + 'random <minimum> <maximum>', 'Example: .random 1 100']);
        return send('RANDOM NUMBER 🎲', ['Result: ' + crypto.randomInt(min, max + 1)]);
      }
      if (command === 'quote') return send('DAILY MOTIVATION ✨', [QUOTES[crypto.randomInt(0, QUOTES.length)], 'Original RedDragon motivation']);
    } catch (error) {
      return send('TOOL ERROR', [error.message || 'Invalid input. Check the command format.']);
    }
  }
};
