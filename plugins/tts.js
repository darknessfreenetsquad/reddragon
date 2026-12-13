'use strict';

const dfsApi = require('../lib/dfs-api');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['tts', 'texttospeech'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const text = args.join(' ').trim();
    if (!text) {
      await socket.sendMessage(from, { text: redDragon('TEXT TO SPEECH', ['Usage: .tts Your text here', 'RedDragon will convert your text into an audio file.'], footer) }, { quoted: msg });
      return;
    }
    if (text.length > 1500) {
      await socket.sendMessage(from, { text: redDragon('TEXT TO SPEECH', ['Please keep the text under 1,500 characters.'], footer) }, { quoted: msg });
      return;
    }
    try {
      const { data } = await dfsApi.get('/api/v1/bot/tts', { text, voice: 'jane' });
      if (typeof data.audioUrl !== 'string' || !/^https:\/\//i.test(data.audioUrl)) throw new Error('DFS TTS route did not return an HTTPS audio link.');
      await socket.sendMessage(from, { audio: { url: data.audioUrl }, mimetype: 'audio/mpeg', fileName: 'RedDragon-TTS.mp3', ptt: false }, { quoted: msg });
    } catch (error) {
      console.error('[TTS] DFS request failed:', error.message);
      await socket.sendMessage(from, { text: redDragon('TTS ERROR', [error.message || 'DFS speech service is unavailable. Try again later.'], footer) }, { quoted: msg });
    }
  }
};
