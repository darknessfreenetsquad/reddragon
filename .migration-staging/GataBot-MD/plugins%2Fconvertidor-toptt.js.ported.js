'use strict';

const { redDragon } = require('../../lib/response-style');
const { readMedia } = require('../../plugins/converter');
const { toPTT } = require('../../lib/converter');

module.exports = {
  commands: ['tovn', 'vn', 'ptt'],

  async run(ctx) {
    const { socket, from, msg, prefix, footer } = ctx;

    try {
      const media = await readMedia(msg);
      if (!media.mime.startsWith('audio/') && !media.mime.startsWith('video/')) {
        throw new Error('Reply to an audio or video message.');
      }

      // FFmpeg detects the actual media format; this extension is only a temp-file hint.
      const inputExtension = media.mime.startsWith('video/') ? 'mp4' : 'mp3';
      const voiceNote = await toPTT(media.buffer, inputExtension);

      await socket.sendMessage(from, {
        audio: voiceNote,
        mimetype: 'audio/ogg; codecs=opus',
        ptt: true
      }, { quoted: msg });
    } catch (error) {
      const detail = error?.message || 'The media could not be converted.';
      await socket.sendMessage(from, {
        text: redDragon('VOICE NOTE CONVERSION', [
          detail,
          `Usage: reply to audio or video with ${prefix || '.'}tovn.`
        ], footer)
      }, { quoted: msg });
    }
  }
};
