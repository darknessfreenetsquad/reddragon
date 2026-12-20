'use strict';

const { readMedia } = require('./converter');
const { toVideo } = require('../lib/converter');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['tovideo'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    try {
      const media = await readMedia(msg);
      if (!media.mime.startsWith('video/')) {
        throw new Error('Reply to a video file. Images, stickers, and audio are not supported by this converter.');
      }
      const extension = media.mime.includes('webm') ? 'webm' : media.mime.includes('quicktime') ? 'mov' : media.mime.includes('matroska') ? 'mkv' : 'mp4';
      const converted = await toVideo(media.buffer, extension);
      if (!converted.length || converted.length > 64 * 1024 * 1024) {
        throw new Error('Converted video is empty or exceeds the 64 MB WhatsApp upload limit.');
      }
      await socket.sendMessage(from, {
        video: converted,
        mimetype: 'video/mp4',
        fileName: 'reddragon-converted.mp4',
        caption: redDragon('VIDEO CONVERTER', ['Converted to MP4 successfully.'], footer)
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('VIDEO CONVERTER', [error.message || 'Conversion failed.'], footer) }, { quoted: msg });
    }
  }
};
