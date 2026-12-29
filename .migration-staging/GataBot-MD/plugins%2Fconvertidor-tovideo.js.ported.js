'use strict';

// Convert a quoted WebP sticker or audio message into an MP4 video.
// This file is staged only and is not enabled by the plugin loader.

const { webp2mp4 } = require('../lib/webp2mp4.js');
const { ffmpeg } = require('../lib/converter.js');
const { redDragon } = require('../lib/response-style');

function getQuotedMessage(msg) {
  if (msg && msg.quoted) return msg.quoted;

  const message = msg && msg.message;
  const contextInfo = message && (
    message.extendedTextMessage?.contextInfo ||
    message.imageMessage?.contextInfo ||
    message.videoMessage?.contextInfo ||
    message.documentMessage?.contextInfo ||
    message.stickerMessage?.contextInfo ||
    message.audioMessage?.contextInfo
  );

  return contextInfo && contextInfo.quotedMessage
    ? contextInfo.quotedMessage
    : null;
}

function getMimeType(quoted) {
  if (!quoted) return '';
  if (quoted.mimetype) return quoted.mimetype;

  const payload = quoted.message || quoted;
  for (const key of ['stickerMessage', 'audioMessage']) {
    if (payload[key]) return payload[key].mimetype || (key === 'stickerMessage' ? 'image/webp' : 'audio/unknown');
  }
  return '';
}

async function downloadQuotedMedia(ctx, quoted) {
  if (quoted && typeof quoted.download === 'function') {
    return quoted.download();
  }
  if (typeof ctx.downloadMediaMessage === 'function') {
    return ctx.downloadMediaMessage(quoted);
  }
  if (ctx.socket && typeof ctx.socket.downloadMediaMessage === 'function') {
    return ctx.socket.downloadMediaMessage(quoted);
  }
  throw new Error('No compatible quoted-media downloader is available in the plugin context.');
}

function themedMessage(title, lines, footer) {
  return redDragon(title, lines, footer || '');
}

module.exports = {
  commands: ['tovideo'],

  async run(ctx) {
    const { socket, from, msg, prefix = '.', footer = '' } = ctx;
    const quoted = getQuotedMessage(msg);
    const usage = `${prefix}tovideo`;

    if (!quoted) {
      await socket.sendMessage(from, {
        text: themedMessage('Quote media to convert', [`Reply to a WebP sticker or audio message with ${usage}.`], footer)
      }, { quoted: msg });
      return;
    }

    const mime = getMimeType(quoted);
    const isWebp = /webp/i.test(mime);
    const isAudio = /audio/i.test(mime);
    if (!isWebp && !isAudio) {
      await socket.sendMessage(from, {
        text: themedMessage('Unsupported media', [`Reply to a WebP sticker or audio message with ${usage}.`], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const media = await downloadQuotedMedia(ctx, quoted);
      if (!Buffer.isBuffer(media) || media.length === 0) {
        throw new Error('Quoted media could not be downloaded.');
      }

      let output;
      if (isWebp) {
        output = await webp2mp4(media);
      } else {
        output = await ffmpeg(
          media,
          ['-filter_complex', 'color', '-pix_fmt', 'yuv420p', '-crf', '51', '-c:a', 'copy', '-shortest'],
          'mp3',
          'mp4'
        );
      }

      if (!Buffer.isBuffer(output) || output.length === 0) {
        throw new Error('The converter returned no video data.');
      }

      await socket.sendMessage(from, {
        video: output,
        mimetype: 'video/mp4',
        fileName: 'converted.mp4',
        caption: themedMessage('Conversion complete', ['The media was converted successfully.'], footer)
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, {
        text: themedMessage('Conversion failed', ['The media could not be converted. Check that the configured downloader and converters are available.'], footer)
      }, { quoted: msg });
    }
  }
};
