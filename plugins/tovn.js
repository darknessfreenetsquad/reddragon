'use strict';
const { readMedia } = require('./converter');
const { toPTT } = require('../lib/converter');
const { redDragon } = require('../lib/response-style');
module.exports = {
  commands: ['tovn', 'toptt', 'tovoice'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    try {
      const media = await readMedia(msg);
      if (!media.mime.startsWith('audio/') && !media.mime.startsWith('video/')) throw new Error('Reply to an audio or video message to convert it into a voice note.');
      const ext = media.mime.includes('webm') ? 'webm' : media.mime.includes('ogg') || media.mime.includes('opus') ? 'ogg' : media.mime.includes('mp4') ? 'mp4' : media.mime.includes('mpeg') || media.mime.includes('mp3') ? 'mp3' : media.mime.includes('wav') ? 'wav' : 'bin';
      const voice = await toPTT(media.buffer, ext);
      await socket.sendMessage(from, { audio: voice, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('VOICE NOTE CONVERSION', [error.message], footer) }, { quoted: msg });
    }
  }
};
