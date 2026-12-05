'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['tts', 'texttospeech'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const text = args.join(' ').trim();
    if (!text) {
      await socket.sendMessage(from, {
        text: redDragon('TEXT TO SPEECH', ['Usage: .tts Your text here', 'RedDragon will convert your text into an audio file.'], footer)
      }, { quoted: msg });
      return;
    }
    if (text.length > 1500) {
      await socket.sendMessage(from, { text: redDragon('TEXT TO SPEECH', ['Please keep the text under 1,500 characters.'], footer) }, { quoted: msg });
      return;
    }
    try {
      const response = await axios.get('https://ab-text-voice.abrahamdw882.workers.dev/', {
        params: { q: text, voicename: 'jane' },
        timeout: 45000
      });
      const audioUrl = response.data?.url || response.data?.audio || response.data?.result?.url;
      if (typeof audioUrl !== 'string' || !/^https?:\/\//i.test(audioUrl)) {
        throw new Error('The speech service did not return a valid audio link.');
      }
      await socket.sendMessage(from, {
        audio: { url: audioUrl },
        mimetype: 'audio/mpeg',
        fileName: 'RedDragon-TTS.mp3',
        ptt: false
      }, { quoted: msg });
    } catch (error) {
      console.error('[TTS] Failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('TTS ERROR', ['The speech service is unavailable or returned an unsupported response. Try again later.'], footer)
      }, { quoted: msg });
    }
  }
};
