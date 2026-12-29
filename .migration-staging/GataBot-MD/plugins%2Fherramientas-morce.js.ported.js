'use strict';

const { redDragon } = require('../lib/response-style');

const ENCODE = {
  a: '•-', b: '-•••', c: '-•-•', d: '-••', e: '•', f: '••-•', g: '--•', h: '••••',
  i: '••', j: '•---', k: '-•-', l: '•-••', m: '--', n: '-•', o: '---', p: '•--•',
  q: '--•-', r: '•-•', s: '•••', t: '-', u: '••-', v: '•••-', w: '•--', x: '-••-',
  y: '-•--', z: '--••',
  '0': '-----', '1': '•----', '2': '••---', '3': '•••--', '4': '••••-',
  '5': '•••••', '6': '-••••', '7': '--•••', '8': '---••', '9': '----•',
  '?': '••--••', '!': '-•-•--', '.': '•-•-•-', ',': '--••--', ';': '-•-•-•',
  ':': '---•••', '+': '•-•-•', '-': '-••••-', '/': '-••-•', '=': '-•••-', ' ': '/'
};

const DECODE = Object.fromEntries(Object.entries(ENCODE).map(([character, code]) => [code, character]));

function encode(value) {
  return Array.from(value.toLowerCase(), character => ENCODE[character] || character).join(' ');
}

function decode(value) {
  return value
    .replace(/\./g, '•')
    .trim()
    .split(/\s+/)
    .map(token => DECODE[token] ?? token)
    .join('');
}

module.exports = {
  commands: ['morse', 'morce'],
  async run(ctx) {
    const { socket, from, msg, args = [], prefix = '.', command = 'morse', footer } = ctx;
    const input = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
    const [mode = '', ...content] = input.split(/\s+/);
    const value = content.join(' ');
    const usage = [
      `Usage: ${prefix}${command} encode <text>`,
      `Example: ${prefix}${command} encode Hello Gata`,
      `Usage: ${prefix}${command} decode <Morse code>`,
      `Example: ${prefix}${command} decode •••• • •-•• •-•• --- / --• •- - •-`,
      'The original Spanish mode names codificar and decodificar are also accepted.'
    ];

    let title = 'MORSE CODE';
    let lines;
    if (!value || !['encode', 'decode', 'codificar', 'decodificar'].includes(mode.toLowerCase())) {
      lines = usage;
    } else if (['encode', 'codificar'].includes(mode.toLowerCase())) {
      title = 'MORSE ENCODER';
      lines = [encode(value) || 'Nothing to encode.'];
    } else {
      title = 'MORSE DECODER';
      lines = [decode(value) || 'Nothing to decode.'];
    }

    await socket.sendMessage(from, {
      text: redDragon(title, lines, footer)
    }, { quoted: msg });
  }
};
