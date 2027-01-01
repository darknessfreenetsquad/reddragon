'use strict';

const axios = require('axios');
const FormData = require('form-data');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const { redDragon } = require('../lib/response-style');

const UPLOAD_ENDPOINT = 'https://catbox.moe/user/api.php';
const MAX_UPLOAD_BYTES = 200 * 1024 * 1024;

function unwrapMessage(message) {
  let current = message;
  for (let i = 0; i < 6; i++) {
    const next = current?.ephemeralMessage?.message ||
      current?.viewOnceMessage?.message ||
      current?.viewOnceMessageV2?.message ||
      current?.viewOnceMessageV2Extension?.message ||
      current?.documentWithCaptionMessage?.message ||
      current?.editedMessage?.message;
    if (!next) break;
    current = next;
  }
  return current || {};
}

function findMedia(msg) {
  const current = unwrapMessage(msg?.message || {});
  const directTypes = ['imageMessage', 'videoMessage', 'audioMessage', 'documentMessage', 'stickerMessage'];
  for (const type of directTypes) {
    if (current[type]) return { content: current[type], type: type.replace(/Message$/, '').toLowerCase() };
  }

  const context = current.extendedTextMessage?.contextInfo ||
    current.imageMessage?.contextInfo ||
    current.videoMessage?.contextInfo ||
    current.documentMessage?.contextInfo ||
    current.audioMessage?.contextInfo ||
    {};
  const quoted = unwrapMessage(context.quotedMessage);
  for (const type of directTypes) {
    if (quoted[type]) return { content: quoted[type], type: type.replace(/Message$/, '').toLowerCase() };
  }
  return null;
}

function extensionFor(mime, fileName, type) {
  const fromName = String(fileName || '').match(/\.[a-z0-9]{1,8}$/i)?.[0];
  if (fromName) return fromName.toLowerCase();
  const known = {
    'image/jpeg': '.jpg', 'image/png': '.png', 'image/gif': '.gif', 'image/webp': '.webp',
    'video/mp4': '.mp4', 'video/quicktime': '.mov', 'audio/mpeg': '.mp3',
    'audio/ogg': '.ogg', 'audio/mp4': '.m4a', 'application/pdf': '.pdf',
    'application/zip': '.zip', 'application/octet-stream': '.bin'
  };
  return known[String(mime || '').toLowerCase()] || (type === 'sticker' ? '.webp' : '.bin');
}

async function downloadMedia(media) {
  const stream = await downloadContentFromMessage(media.content, media.type);
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > MAX_UPLOAD_BYTES) throw new Error('File is larger than the 200 MB upload limit.');
    chunks.push(chunk);
  }
  const buffer = Buffer.concat(chunks);
  if (!buffer.length) throw new Error('WhatsApp returned an empty media file.');
  return buffer;
}

module.exports = {
  commands: ['tourl', 'upload', 'geturl', 'uguu'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    const media = findMedia(msg);
    if (!media) {
      await socket.sendMessage(from, {
        text: redDragon('TO URL ERROR', [
          'Reply to an image, video, audio, sticker, or document.',
          'You can also send .tourl with media attached.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, {
      text: redDragon('TO URL', ['Downloading media and uploading to Catbox...'], footer)
    }, { quoted: msg });

    try {
      const buffer = await downloadMedia(media);
      const mime = media.content.mimetype || 'application/octet-stream';
      const filename = (media.content.fileName || 'reddragon-upload') + extensionFor(mime, media.content.fileName, media.type);
      const form = new FormData();
      form.append('reqtype', 'fileupload');
      form.append('userhash', '');
      form.append('fileToUpload', buffer, {
        filename,
        contentType: mime,
        knownLength: buffer.length
      });

      const response = await axios.post(UPLOAD_ENDPOINT, form, {
        headers: form.getHeaders(),
        maxBodyLength: MAX_UPLOAD_BYTES + 1024 * 1024,
        maxContentLength: 1024 * 1024,
        timeout: 120000,
        validateStatus: status => status >= 200 && status < 300
      });

      const uploadUrl = String(response.data || '').trim();
      if (!/^https?:\/\//i.test(uploadUrl) || /error|invalid|failed/i.test(uploadUrl)) {
        throw new Error(uploadUrl.slice(0, 300) || 'Catbox did not return a valid file URL.');
      }

      const sizeMB = (buffer.length / (1024 * 1024)).toFixed(2);
      await socket.sendMessage(from, {
        text: redDragon('UPLOAD SUCCESSFUL', [
          'Host: Catbox',
          'Type: ' + mime,
          'Size: ' + sizeMB + ' MB',
          'URL: ' + uploadUrl,
          'ʀᴇᴅᴅʀᴀɢᴏɴ ᴅғs'
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[TOURL] Catbox upload failed:', error.response?.data || error.message);
      const detail = String(error.response?.data || error.message || 'Unknown error.').trim().slice(0, 350);
      await socket.sendMessage(from, {
        text: redDragon('UPLOAD FAILED', [
          detail,
          'Check the file size and try again.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
