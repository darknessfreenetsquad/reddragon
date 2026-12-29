'use strict';

const { redDragon } = require('../lib/response-style');

const commands = ['google-lyrics', 'lyricsgoogle', 'googlelyrics'];

function quotedText(msg) {
  if (typeof msg?.quoted?.text === 'string') return msg.quoted.text;

  const quoted = msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage;
  if (typeof quoted?.conversation === 'string') return quoted.conversation;
  if (typeof quoted?.extendedTextMessage?.text === 'string') return quoted.extendedTextMessage.text;
  return '';
}

function display(value) {
  return value == null || value === '' ? 'Not available' : String(value);
}

async function run(ctx) {
  const query = (Array.isArray(ctx.args) ? ctx.args.join(' ') : '').trim() || quotedText(ctx.msg).trim();
  if (!query) {
    const prefix = ctx.prefix || '.';
    const text = redDragon('Google Lyrics', [`Usage: ${prefix}google-lyrics <song title or artist>`, 'You can also reply to a message containing a song title.'], ctx.footer || '');
    await ctx.socket.sendMessage(ctx.from, { text }, { quoted: ctx.msg });
    return;
  }

  try {
    // The source plugin relies on this project-local lyrics provider; load it only when invoked.
    const providerModule = require('../lib/lyricsgg.js');
    const findLyrics = typeof providerModule === 'function' ? providerModule : providerModule.default;
    if (typeof findLyrics !== 'function') {
      throw new TypeError('The lyrics provider must export a function.');
    }

    const result = await findLyrics(query);
    if (!result) throw new Error('The lyrics provider returned no result.');

    const lines = [
      `Title: ${display(result.titulo)}`,
      `Artist: ${display(result.artista)}`,
      `Album: ${display(result.albulm ?? result.album)}`,
      `Release date: ${display(result.fecha)}`,
      `Genres: ${display(result.Generos ?? result.generos)}`,
      '',
      display(result.letra ?? result.lyrics)
    ];
    const text = redDragon('Google Lyrics', lines, ctx.footer || '');
    await ctx.socket.sendMessage(ctx.from, { text }, { quoted: ctx.msg });
  } catch (error) {
    console.error('[google-lyrics] Lookup failed:', error);
    const prefix = ctx.prefix || '.';
    const text = redDragon('Google Lyrics', [
      'Lyrics could not be retrieved. Check that the local lyrics provider is installed and try again.',
      `Command: ${prefix}google-lyrics`
    ], ctx.footer || '');
    await ctx.socket.sendMessage(ctx.from, { text }, { quoted: ctx.msg });
  }
}

module.exports = { commands, run };
