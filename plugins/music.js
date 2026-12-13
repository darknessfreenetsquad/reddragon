'use strict';

const { redDragon } = require('../lib/response-style');
const { sendQuickReplyButtons } = require('../lib/interactive-buttons');
const dfsApi = require('../lib/dfs-api');

const PROVIDER_ORDER = ['audius', 'soundcloud', 'jamendo', 'spotify', 'applemusic'];
const MAX_AUDIO_BYTES = 15 * 1024 * 1024;
const MEDIA_TOKEN_TTL = 10 * 60 * 1000;
const pendingMedia = new Map();

function cleanText(value, fallback = 'Unknown') {
  return String(value || fallback).replace(/[\r\n]+/g, ' ').trim().slice(0, 180);
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return 'unknown length';
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

function captionFor(item, title = 'MUSIC') {
  return redDragon(title, [
    `Provider: ${cleanText(item.provider).toUpperCase()}`,
    `Title: ${cleanText(item.title)}`,
    `Artist: ${cleanText(item.artist)}`,
    `Length: ${formatDuration(item.duration)}`,
    item.preview ? 'Type: official preview' : 'Type: provider stream',
    item.url ? `Source: ${item.url}` : ''
  ]);
}

async function searchMusic(query, requestedProvider = '') {
  const phrase = String(query || '').trim();
  if (!phrase) throw new Error('Enter a song or artist name.');
  const provider = String(requestedProvider || '').toLowerCase();
  if (provider && !PROVIDER_ORDER.includes(provider)) throw new Error('Unknown music provider.');
  const { data } = await dfsApi.get('/api/v1/bot/music/search', { q: phrase, ...(provider ? { provider } : {}) });
  return {
    items: Array.isArray(data.items) ? data.items.map(item => ({ ...item, audioUrl: null, audioHeaders: {} })) : [],
    failures: Array.isArray(data.failures) ? data.failures : []
  };
}

async function downloadAudio(item) {
  if (!item?.mediaToken) throw new Error('DFS did not return a short-lived media token for this track.');
  const response = await dfsApi.get('/api/v1/bot/music/stream', { token: item.mediaToken }, { responseType: 'arraybuffer' });
  const buffer = Buffer.isBuffer(response.data) ? response.data : Buffer.from(response.data || []);
  const contentType = String(response.headers?.['content-type'] || '').toLowerCase();
  if (!buffer.length || buffer.length > MAX_AUDIO_BYTES) throw new Error('DFS API returned an invalid or oversized audio file.');
  if (contentType.includes('text/html') || contentType.includes('application/json')) throw new Error('DFS API returned an error page instead of audio.');
  return buffer;
}

function rememberMedia(item) {
  const token = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  pendingMedia.set(token, { item, expiresAt: Date.now() + MEDIA_TOKEN_TTL });
  for (const [key, value] of pendingMedia) if (value.expiresAt < Date.now()) pendingMedia.delete(key);
  return token;
}

function getRememberedMedia(token) {
  const entry = pendingMedia.get(String(token || ''));
  if (!entry || entry.expiresAt < Date.now()) {
    if (token) pendingMedia.delete(String(token));
    return null;
  }
  return entry.item;
}

async function sendMediaChoice(ctx, item) {
  const token = rememberMedia(item);
  await sendQuickReplyButtons(ctx.socket, ctx.from, {
    text: redDragon('MUSIC READY', [
      `Provider: ${cleanText(item.provider).toUpperCase()}`,
      `Title: ${cleanText(item.title)}`,
      `Artist: ${cleanText(item.artist)}`,
      `Length: ${formatDuration(item.duration)}`,
      'Choose how you want to receive this track.'
    ], ctx.footer),
    title: 'RED XMD MUSIC',
    footer: 'RedDragon Music',
    buttons: [
      { label: 'MP3 AUDIO', id: `.musicaudio ${token}` },
      { label: 'MP3 DOCUMENT', id: `.musicdoc ${token}` }
    ],
    quoted: ctx.msg
  });
}

async function runMusicCommand(ctx, { provider = '', title = 'MUSIC' } = {}) {
  const { socket, from, msg, args = [], footer, command = 'music' } = ctx;
  if (command === 'musicaudio' || command === 'musicdoc') {
    const item = getRememberedMedia(args[0]);
    if (!item) {
      await socket.sendMessage(from, { text: redDragon('MUSIC BUTTON', ['This media button has expired. Run .music again.'], footer) }, { quoted: msg });
      return;
    }
    try {
      const buffer = await downloadAudio(item);
      const safeTitle = cleanText(item.title, 'red-mini-music').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 60) || 'red-mini-music';
      const caption = captionFor(item, command === 'musicdoc' ? 'MUSIC DOCUMENT' : 'MUSIC AUDIO');
      if (command === 'musicdoc') {
        await socket.sendMessage(from, { document: buffer, mimetype: 'audio/mpeg', fileName: `${safeTitle}.mp3`, caption }, { quoted: msg });
      } else {
        await socket.sendMessage(from, { audio: buffer, mimetype: 'audio/mpeg', ptt: false, caption }, { quoted: msg });
      }
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('MUSIC MEDIA ERROR', [error.message, 'Try .music again for another provider.'], footer) }, { quoted: msg });
    }
    return;
  }

  const phrase = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
  if (!phrase) {
    await socket.sendMessage(from, { text: redDragon(title === 'MUSIC' ? 'MUSIC SEARCH' : title, [
      `Usage: .${command} <song or artist>`,
      'Search and media streaming are routed through the DFS API.',
      'YouTube links are inspection-only; use a song title for Audius search.'
    ], footer) }, { quoted: msg });
    return;
  }
  if (/^https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\//i.test(phrase)) {
    await socket.sendMessage(from, { text: redDragon(title, [
      'YouTube URLs can be inspected with .ytv1 or .ytv2.',
      'DFS has no authorized YouTube media-download provider.',
      'Use a song title to search the available DFS music catalog.'
    ], footer) }, { quoted: msg });
    return;
  }
  await socket.sendMessage(from, { react: { text: '🎵', key: msg.key } }).catch(() => {});
  try {
    const search = await searchMusic(phrase, provider);
    if (!search.items.length) {
      await socket.sendMessage(from, { text: redDragon('MUSIC SEARCH', [
        'No result could be found.',
        ...search.failures.slice(0, 3)
      ], footer) }, { quoted: msg });
      return;
    }
    let linkItem = null;
    for (const item of search.items) {
      if (!item.mediaToken) { linkItem ||= item; continue; }
      try { await sendMediaChoice(ctx, item); return; }
      catch (mediaError) {
        console.error(`${item.provider} DFS media error:`, mediaError.message);
        search.failures.push(`${item.provider}: DFS stream is unavailable`);
      }
    }
    const item = linkItem || search.items[0];
    await socket.sendMessage(from, { text: redDragon('MUSIC LINK', [
      `Provider: ${cleanText(item.provider)}`,
      `Title: ${cleanText(item.title)}`,
      `Artist: ${cleanText(item.artist)}`,
      'This provider returned metadata only; no stream token was available.',
      item.url ? `Open: ${item.url}` : ''
    ], footer) }, { quoted: msg });
  } catch (error) {
    console.error(`${command} DFS music error:`, error.message);
    await socket.sendMessage(from, { text: redDragon('MUSIC ERROR', [error.message], footer) }, { quoted: msg });
  }
}

module.exports = {
  commands: ['music', 'audius', 'soundcloud', 'jamendo', 'spotify', 'applemusic', 'musicaudio', 'musicdoc'],
  hiddenCommands: ['musicaudio', 'musicdoc'],
  PROVIDER_ORDER,
  searchMusic,
  downloadAudio,
  runMusicCommand,
  async run(ctx) {
    const provider = ctx.command === 'music' ? '' : ctx.command;
    return runMusicCommand(ctx, { provider, title: ctx.command === 'music' ? 'MUSIC' : ctx.command.toUpperCase() });
  }
};
