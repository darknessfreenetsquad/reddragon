'use strict';

const { redDragon } = require('../lib/response-style');
const music = require('./music');

const COMMANDS = ['soundcloud2', 'soundcloudr2'];

function responseText(title, lines, footer) {
  return redDragon(title, lines, footer);
}

async function sendText(ctx, title, lines) {
  const { socket, from, msg, footer } = ctx;
  await socket.sendMessage(from, {
    text: responseText(title, lines, footer)
  }, { quoted: msg });
}

module.exports = {
  commands: COMMANDS,

  async run(ctx) {
    const { socket, from, msg, args = [], prefix = '.', command = '' } = ctx;
    const query = args.join(' ').trim();
    const downloadMode = String(command).toLowerCase() === 'soundcloudr2';

    if (!query) {
      await sendText(ctx, 'SOUNDCLOUD', [
        `Usage: ${prefix}${downloadMode ? 'soundcloudr2' : 'soundcloud2'} <song or artist>`,
        downloadMode
          ? 'Enter a SoundCloud search phrase to retrieve the matching track.'
          : 'Search SoundCloud for a matching track.'
      ]);
      return;
    }

    try {
      // Reuse the bot's configured SoundCloud provider rather than an unknown
      // download API or an HTML-scraping endpoint from the source environment.
      const item = await music.searchSoundCloud(query);
      if (!item) {
        await sendText(ctx, 'SOUNDCLOUD SEARCH', ['No matching track was found.']);
        return;
      }

      if (!downloadMode) {
        await sendText(ctx, 'SOUNDCLOUD RESULT', [
          `Title: ${item.title}`,
          `Artist: ${item.artist}`,
          item.url ? `Source: ${item.url}` : '',
          `To receive the track, run: ${prefix}soundcloudr2 ${query}`
        ]);
        return;
      }

      const audio = await music.downloadAudio(item);
      if (!audio) {
        await sendText(ctx, 'SOUNDCLOUD DOWNLOAD', [
          'The provider did not return an audio stream for this track.',
          item.url ? `Open the track: ${item.url}` : ''
        ]);
        return;
      }

      const safeTitle = String(item.title || 'soundcloud-track')
        .replace(/[\\/:*?"<>|\r\n]/g, '_')
        .slice(0, 80);
      await socket.sendMessage(from, {
        audio,
        fileName: `${safeTitle || 'soundcloud-track'}.mp3`,
        mimetype: 'audio/mpeg',
        ptt: false,
        caption: responseText('SOUNDCLOUD AUDIO', [
          `Title: ${item.title}`,
          `Artist: ${item.artist}`,
          item.url ? `Source: ${item.url}` : ''
        ], ctx.footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('SoundCloud plugin error:', error?.message || error);
      await sendText(ctx, 'SOUNDCLOUD ERROR', [
        'SoundCloud could not process this request. Check provider configuration and try again.'
      ]);
    }
  }
};
