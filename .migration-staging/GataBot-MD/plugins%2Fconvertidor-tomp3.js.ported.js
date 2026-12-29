'use strict';

const { toAudio } = require('../lib/converter');
const { readMedia } = require('./converter');
const { redDragon } = require('../lib/response-style');

const INPUT_EXTENSIONS = {
  'audio/aac': 'aac',
  'audio/m4a': 'm4a',
  'audio/mp3': 'mp3',
  'audio/mpeg': 'mp3',
  'audio/ogg': 'ogg',
  'audio/opus': 'opus',
  'audio/wav': 'wav',
  'audio/webm': 'webm',
  'video/3gpp': '3gp',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm'
};

module.exports = {
  commands: ['tomp3', 'toaudio'],

  async run(ctx) {
    const { socket, from, msg, prefix = '.', footer } = ctx;

    try {
      const media = await readMedia(msg);
      const mime = String(media.mime || '').split(';')[0].trim().toLowerCase();
      if (!mime.startsWith('audio/') && !mime.startsWith('video/')) {
        throw new Error('Reply to an audio or video file to convert it to MP3.');
      }

      if (typeof socket.sendPresenceUpdate === 'function') {
        await socket.sendPresenceUpdate('recording', from);
      }

      const extension = INPUT_EXTENSIONS[mime] || mime.split('/')[1] || 'bin';
      let audio;
      try {
        audio = await toAudio(media.buffer, extension);
      } catch {
        throw new Error('This file could not be converted to MP3. Please try another audio or video file.');
      }
      if (!Buffer.isBuffer(audio) || audio.length === 0) {
        throw new Error('The conversion did not produce an MP3 file.');
      }

      await socket.sendMessage(from, {
        audio,
        mimetype: 'audio/mpeg',
        ptt: false
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('MP3 CONVERSION FAILED', [
          error.message || 'Unable to convert this media to MP3.',
          `Usage: ${prefix}tomp3 (reply to audio or video)`
        ], footer)
      }, { quoted: msg });
    }
  }
};
