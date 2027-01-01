'use strict';

/*
 * plugins/audio-sticker.js
 * Audio sticker creator, adapted for ʀᴇᴅᴅʀᴀɢᴏɴ DFS.
 * Original logic credit: RABBIT (India).
 *
 * Usage:
 *   Reply to a photo/sticker with .audiosticker
 *   Then reply to an audio/voice note with .audiosticker within 60 seconds.
 *   Reply to a video with .audiosticker to make an animated audio sticker.
 *   .audiosticker PackName|Author
 *   .audiosticker cancel
 */

const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const ffmpegPath = require('ffmpeg-static');
const {
  proto,
  downloadMediaMessage,
  normalizeMessageContent,
  getContentType,
  prepareWAMessageMedia
} = require('@whiskeysockets/baileys');
const { redDragon } = require('../lib/response-style');

const execFileAsync = promisify(execFile);
const MAX_SECONDS = 25;
const SESSION_SECONDS = 60;
const MAX_MEDIA_BYTES = 20 * 1024 * 1024;
const BRAND_PACK = 'ʀᴇᴅᴅʀᴀɢᴏɴ';
const BRAND_AUTHOR = 'darknessfreenetsquad';
if (!globalThis.asSessions) globalThis.asSessions = new Map();
const sessions = globalThis.asSessions;

function runFfmpeg(args) {
  if (!ffmpegPath) throw new Error('FFmpeg binary is unavailable. Reinstall dependencies.');
  return execFileAsync(ffmpegPath, args, { maxBuffer: 4 * 1024 * 1024 });
}

function patchAudioStickerProto() {
  const M = proto?.Message;
  if (!M || M.asPatched) return;
  if (M.StickerMessage?.encode) {
    const original = M.StickerMessage.encode;
    M.StickerMessage.encode = function encodeStickerWithAudio(message, writer) {
      const audio = message?.audioMessage;
      if (audio && Object.prototype.hasOwnProperty.call(message, 'audioMessage')) delete message.audioMessage;
      const output = original.call(this, message, writer);
      if (audio && M.AudioMessage?.encode) {
        message.audioMessage = audio;
        M.AudioMessage.encode(audio, writer.uint32(210).fork()).ldelim();
      }
      return output;
    };
    if (typeof M.StickerMessage.fromObject === 'function') {
      const fromObject = M.StickerMessage.fromObject;
      M.StickerMessage.fromObject = function stickerFromObject(object) {
        const message = fromObject.call(this, object);
        if (object?.audioMessage) {
          message.audioMessage = M.AudioMessage?.fromObject
            ? M.AudioMessage.fromObject(object.audioMessage)
            : object.audioMessage;
        }
        return message;
      };
    }
  }

  const originalMessageEncode = M.encode;
  M.encode = function encodeMessageWithAudioSticker(message, writer) {
    const audioSticker = message?.audioStickerMessage;
    if (audioSticker) {
      if (Object.prototype.hasOwnProperty.call(message, 'stickerMessage')) delete message.stickerMessage;
      delete message.audioStickerMessage;
    }
    const output = originalMessageEncode.call(this, message, writer);
    if (audioSticker && M.FutureProofMessage?.encode) {
      message.audioStickerMessage = audioSticker;
      M.FutureProofMessage.encode(audioSticker, writer.uint32(1074).fork()).ldelim();
    }
    return output;
  };

  if (typeof M.fromObject === 'function') {
    const originalFromObject = M.fromObject;
    M.fromObject = function messageFromObject(object) {
      const message = originalFromObject.call(this, object);
      if (object?.audioStickerMessage) {
        const inner = object.audioStickerMessage.message || object.audioStickerMessage;
        if (inner?.stickerMessage?.audioMessage) {
          inner.stickerMessage.audioMessage = inner.stickerMessage.audioMessage;
        }
        message.audioStickerMessage = { message: inner };
        delete message.stickerMessage;
        if (inner) Object.setPrototypeOf(message, inner);
      }
      return message;
    };
  }
  M.asPatched = true;
}

function clearSession(key) {
  const session = sessions.get(key);
  if (session?.timer) clearTimeout(session.timer);
  sessions.delete(key);
}

function exifData(pack, author) {
  const metadata = {
    'sticker-pack-id': 'com.darknessfreenetsquad.reddragon.audiosticker',
    'sticker-pack-name': String(pack || BRAND_PACK),
    'sticker-pack-publisher': String(author || BRAND_AUTHOR),
    emojis: ['🔊']
  };
  const header = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00,
    0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00
  ]);
  const json = Buffer.from(JSON.stringify(metadata), 'utf8');
  const exif = Buffer.concat([header, json]);
  exif.writeUIntLE(json.length, 14, 4);
  return exif;
}

function addExif(webp, exif) {
  if (!Buffer.isBuffer(webp) || webp.length < 16 ||
      webp.toString('ascii', 0, 4) !== 'RIFF' ||
      webp.toString('ascii', 8, 12) !== 'WEBP') return webp;
  const chunks = [];
  let offset = 12;
  let hasVp8x = false;
  let animated = false;
  while (offset + 8 <= webp.length) {
    const id = webp.toString('ascii', offset, offset + 4);
    const size = webp.readUInt32LE(offset + 4);
    const end = offset + 8 + size + (size % 2);
    if (end > webp.length) break;
    if (id === 'VP8X') hasVp8x = true;
    if (id === 'ANIM' || id === 'ANMF') animated = true;
    if (id !== 'EXIF') chunks.push(Buffer.from(webp.subarray(offset, end)));
    offset = end;
  }
  if (!hasVp8x) {
    const vp8x = Buffer.alloc(18);
    vp8x.write('VP8X', 0, 4, 'ascii');
    vp8x.writeUInt32LE(10, 4);
    vp8x[8] = 0x08 | (animated ? 0x02 : 0);
    vp8x.writeUIntLE(511, 12, 3);
    vp8x.writeUIntLE(511, 15, 3);
    chunks.unshift(vp8x);
  } else {
    const vp8x = chunks.find(chunk => chunk.toString('ascii', 0, 4) === 'VP8X');
    if (vp8x?.length >= 18) {
      vp8x[8] |= 0x08;
      if (animated) vp8x[8] |= 0x02;
    }
  }
  const chunkHeader = Buffer.alloc(8);
  chunkHeader.write('EXIF', 0, 4, 'ascii');
  chunkHeader.writeUInt32LE(exif.length, 4);
  const padding = exif.length % 2 ? Buffer.from([0]) : Buffer.alloc(0);
  const body = Buffer.concat([...chunks, chunkHeader, exif, padding]);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 4, 'ascii');
  header.writeUInt32LE(body.length + 4, 4);
  header.write('WEBP', 8, 4, 'ascii');
  return Buffer.concat([header, body]);
}

function isAnimatedWebp(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 22) return false;
  if (buffer.toString('ascii', 12, 16) === 'VP8X' && (buffer[20] & 0x02)) return true;
  return buffer.includes(Buffer.from('ANIM'));
}

async function withTempFiles(inputBuffer, inputExt, callback) {
  const id = crypto.randomBytes(6).toString('hex');
  const input = path.join(os.tmpdir(), 'rd_as_in_' + id + '.' + inputExt);
  const output = path.join(os.tmpdir(), 'rd_as_out_' + id + '.webp');
  try {
    await fs.writeFile(input, inputBuffer);
    return await callback(input, output);
  } finally {
    await fs.unlink(input).catch(() => {});
    await fs.unlink(output).catch(() => {});
  }
}

async function imageToWebp(buffer) {
  return withTempFiles(buffer, 'jpg', async (input, output) => {
    await runFfmpeg([
      '-y', '-i', input, '-vf',
      'scale=512:512:force_original_aspect_ratio=increase,crop=512:512,format=rgba,setsar=1',
      '-frames:v', '1', '-c:v', 'libwebp', '-lossless', '0', '-q:v', '85',
      '-compression_level', '6', '-an', output
    ]);
    return fs.readFile(output);
  });
}

async function videoToWebp(buffer) {
  return withTempFiles(buffer, 'mp4', async (input, output) => {
    let result;
    for (const [fps, quality] of [[10, 80], [10, 70], [8, 60], [8, 45]]) {
      await runFfmpeg([
        '-y', '-i', input, '-t', String(MAX_SECONDS), '-vf',
        'fps=' + fps + ',scale=512:512:force_original_aspect_ratio=increase,crop=512:512,format=rgba,setsar=1',
        '-c:v', 'libwebp', '-lossless', '0', '-compression_level', '6',
        '-q:v', String(quality), '-loop', '0', '-preset', 'picture', '-an',
        '-vsync', '0', output
      ]);
      result = await fs.readFile(output);
      if (result.length <= 500 * 1024) break;
    }
    if (!isAnimatedWebp(result)) throw new Error('The video could not be converted into an animated sticker.');
    if (result.length > 1024 * 1024) throw new Error('The animated sticker is too large. Try a shorter video.');
    return result;
  });
}

async function makeSticker(buffer, kind, pack, author) {
  const webp = kind === 'video' ? await videoToWebp(buffer) : await imageToWebp(buffer);
  return addExif(webp, exifData(pack, author));
}

function detectMedia(message) {
  if (!message) return { kind: null, mime: '', seconds: 0 };
  let content = normalizeMessageContent(message) || message;
  for (let i = 0; i < 6 && content; i += 1) {
    const nested = content.ephemeralMessage?.message ||
      content.viewOnceMessageV2?.message ||
      content.viewOnceMessageV2Extension?.message ||
      content.viewOnceMessage?.message ||
      content.documentWithCaptionMessage?.message ||
      content.editedMessage?.message;
    if (!nested) break;
    content = nested;
  }
  const type = getContentType(content) || '';
  const media = content[type] || {};
  const mime = String(media.mimetype || '').toLowerCase();
  const seconds = Number(media.seconds || 0);
  if (/video/i.test(type) || mime.startsWith('video/')) return { kind: 'video', mime: mime || 'video/mp4', seconds };
  if (/sticker/i.test(type) || /webp/i.test(mime)) return { kind: 'sticker', mime: 'image/webp', seconds };
  if (/image/i.test(type) || mime.startsWith('image/')) return { kind: 'image', mime: mime || 'image/jpeg', seconds: 0 };
  if (/audio/i.test(type) || /audio|ogg|opus|mpeg|mp3|wav|m4a|aac/i.test(mime)) return { kind: 'audio', mime: mime || 'audio/mpeg', seconds };
  return { kind: null, mime: '', seconds: 0 };
}

function getContext(message) {
  const content = normalizeMessageContent(message) || message || {};
  const type = getContentType(content);
  return content[type]?.contextInfo || content.extendedTextMessage?.contextInfo ||
    content.imageMessage?.contextInfo || content.videoMessage?.contextInfo ||
    content.audioMessage?.contextInfo || content.stickerMessage?.contextInfo || {};
}

async function downloadBuffer(socket, chat, node, keyId, participant) {
  if (!node || !keyId) throw new Error('Could not locate the replied media message.');
  const message = { key: { remoteJid: chat, id: keyId, ...(participant ? { participant } : {}) }, message: node };
  const buffer = await downloadMediaMessage(message, 'buffer', {}, {
    logger: { info() {}, warn() {}, error() {}, debug() {}, trace() {}, child() { return this; } },
    reuploadRequest: failed => {
      if (typeof socket.updateMediaMessage !== 'function') throw new Error('Media re-upload is unavailable.');
      return socket.updateMediaMessage(failed?.message ? failed : message);
    }
  });
  if (!Buffer.isBuffer(buffer) || !buffer.length) throw new Error('WhatsApp returned an empty media file.');
  if (buffer.length > MAX_MEDIA_BYTES) throw new Error('Media exceeds the 20 MB limit.');
  return buffer;
}

function audioDuration(stderr) {
  const matches = [...String(stderr || '').matchAll(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/g)];
  if (!matches.length) return 0;
  const last = matches[matches.length - 1];
  return Number(last[1]) * 3600 + Number(last[2]) * 60 + Number(last[3]);
}

async function audioMessageFromBuffer(socket, buffer, extension, fallbackSeconds) {
  const id = crypto.randomBytes(6).toString('hex');
  const input = path.join(os.tmpdir(), 'rd_as_audio_' + id + '.' + extension);
  const output = path.join(os.tmpdir(), 'rd_as_audio_' + id + '.ogg');
  try {
    await fs.writeFile(input, buffer);
    const { stderr } = await runFfmpeg([
      '-y', '-i', input, '-vn', '-map', '0:a:0', '-t', String(MAX_SECONDS),
      '-af', 'aresample=48000:async=1:first_pts=0', '-c:a', 'libopus',
      '-b:a', '48k', '-vbr', 'on', '-compression_level', '10',
      '-ac', '1', '-ar', '48000', '-application', 'audio',
      '-avoid_negative_ts', 'make_zero', '-f', 'ogg', output
    ]);
    const ogg = await fs.readFile(output);
    if (ogg.length < 200) throw new Error('The audio output is empty or too short.');
    const prepared = await prepareWAMessageMedia(
      { audio: ogg, mimetype: 'audio/ogg; codecs=opus', ptt: true },
      { upload: socket.waUploadToServer }
    );
    const seconds = audioDuration(stderr) || fallbackSeconds || 5;
    prepared.audioMessage.seconds = Math.max(1, Math.min(MAX_SECONDS, Math.round(seconds)));
    prepared.audioMessage.ptt = true;
    prepared.audioMessage.mimetype = 'audio/ogg; codecs=opus';
    return prepared.audioMessage;
  } finally {
    await fs.unlink(input).catch(() => {});
    await fs.unlink(output).catch(() => {});
  }
}

async function sendAudioSticker(socket, chat, stickerBuffer, animated, audioMessage) {
  patchAudioStickerProto();
  const prepared = await prepareWAMessageMedia(
    { sticker: stickerBuffer, isAnimated: Boolean(animated) },
    { upload: socket.waUploadToServer }
  );
  prepared.stickerMessage.isAnimated = Boolean(animated);
  prepared.stickerMessage.audioMessage = audioMessage;
  const payload = {
    __proto__: prepared,
    audioStickerMessage: { message: prepared },
    messageContextInfo: { messageSecret: crypto.randomBytes(32) }
  };
  await socket.relayMessage(chat, payload, {});
}

function audioExtension(mime) {
  if (/ogg|opus/i.test(mime)) return 'ogg';
  if (/mp4|m4a|aac/i.test(mime)) return 'm4a';
  if (/wav/i.test(mime)) return 'wav';
  return 'mp3';
}

module.exports = {
  commands: ['audiosticker', 'saudio'],
  async run(ctx) {
    const { socket, from, msg, args = [], footer } = ctx;
    const sessionKey = from + ':' + (ctx.sender || '');
    const session = sessions.get(sessionKey);
    const raw = args.join(' ').trim();
    const context = getContext(msg?.message);
    const quoted = context.quotedMessage;
    const ownInfo = detectMedia(msg?.message);
    const quotedInfo = detectMedia(quoted);
    const ownVisual = ['image', 'video', 'sticker'].includes(ownInfo.kind);
    const quotedVisual = ['image', 'video', 'sticker'].includes(quotedInfo.kind);
    const ownAudio = ownInfo.kind === 'audio';
    const quotedAudio = quotedInfo.kind === 'audio';
    const react = async emoji => {
      try { await socket.sendMessage(from, { react: { text: emoji, key: msg.key } }); } catch (_) {}
    };
    const reply = async text => socket.sendMessage(from, { text: redDragon('AUDIO STICKER', [text], footer) }, { quoted: msg });

    if (/^(cancel|stop|batal)$/i.test(raw)) {
      if (!session) return reply('There is no active Audio Sticker session.');
      clearSession(sessionKey);
      await react('✅');
      return reply('Audio Sticker session cancelled.');
    }

    if (session && !session.processing && (ownAudio || quotedAudio) && !ownVisual && !quotedVisual) {
      const audioNode = ownAudio ? msg.message : quoted;
      const audioInfo = ownAudio ? ownInfo : quotedInfo;
      const audioId = ownAudio ? msg.key.id : context.stanzaId;
      const participant = ownAudio ? (msg.key.participant || ctx.sender) : (context.participant || ctx.sender);
      session.processing = true;
      await react('⏳');
      try {
        const audioBuffer = await downloadBuffer(socket, from, audioNode, audioId, participant);
        const audioMessage = await audioMessageFromBuffer(socket, audioBuffer, audioExtension(audioInfo.mime), audioInfo.seconds);
        await sendAudioSticker(socket, from, session.stickerBuffer, session.isAnimated, audioMessage);
        clearSession(sessionKey);
        await react('✅');
      } catch (error) {
        session.processing = false;
        console.error('[REDDRAGON AUDIO STICKER SESSION]', error);
        await react('❌');
        await reply('Could not attach audio: ' + String(error?.message || error).slice(0, 140));
      }
      return;
    }

    if (!ownVisual && !quotedVisual && !ownAudio && !quotedAudio) {
      if (session) {
        const remaining = Math.max(1, Math.ceil((session.expiresAt - Date.now()) / 1000));
        return reply('Session active (' + remaining + ' seconds left). Reply to an MP3 or voice note with .audiosticker, or use .audiosticker cancel.');
      }
      return reply(
        'Create a sticker that plays audio when tapped.\\n\\n' +
        '*PHOTO / STICKER MODE*\\n' +
        '1. Reply to a photo or sticker with .audiosticker.\\n' +
        '2. Within 60 seconds, reply to an MP3 or voice note with .audiosticker.\\n\\n' +
        '*VIDEO MODE*\\n' +
        'Reply to a video (maximum 25 seconds) with .audiosticker. Its audio is attached automatically.\\n\\n' +
        '*CUSTOM PACK*\\n.audiosticker PackName|Author'
      );
    }

    if (!ownVisual && !quotedVisual && (ownAudio || quotedAudio)) {
      return reply('No photo or sticker selected. Reply to a photo or sticker with .audiosticker first, then send the audio within 60 seconds.');
    }

    await react('⏳');
    try {
      patchAudioStickerProto();
      let pack = BRAND_PACK;
      let author = BRAND_AUTHOR;
      if (raw.includes('|')) {
        const parts = raw.split('|').map(part => part.trim());
        if (parts[0]) pack = parts[0].slice(0, 80);
        if (parts[1]) author = parts[1].slice(0, 80);
      }
      const visualNode = ownVisual ? msg.message : quoted;
      const visualInfo = ownVisual ? ownInfo : quotedInfo;
      const visualId = ownVisual ? msg.key.id : context.stanzaId;
      const visualParticipant = ownVisual ? (msg.key.participant || ctx.sender) : (context.participant || ctx.sender);
      const video = visualInfo.kind === 'video';
      if (video && visualInfo.seconds > MAX_SECONDS) {
        await react('❌');
        return reply('Maximum video duration is 25 seconds.');
      }
      const visualBuffer = await downloadBuffer(socket, from, visualNode, visualId, visualParticipant);
      if (visualInfo.kind === 'sticker') {
        throw new Error('Reply to a photo or video. Existing stickers are not accepted as source media in this build.');
      }
      const stickerBuffer = await makeSticker(visualBuffer, visualInfo.kind, pack, author);
      const animated = video || isAnimatedWebp(stickerBuffer);

      if (ownVisual && quotedAudio) {
        const audioBuffer = await downloadBuffer(socket, from, quoted, context.stanzaId, context.participant || ctx.sender);
        const audioMessage = await audioMessageFromBuffer(socket, audioBuffer, audioExtension(quotedInfo.mime), quotedInfo.seconds);
        await sendAudioSticker(socket, from, stickerBuffer, animated, audioMessage);
        clearSession(sessionKey);
        await react('✅');
        return;
      }

      if (video) {
        const audioMessage = await audioMessageFromBuffer(socket, visualBuffer, 'mp4', visualInfo.seconds);
        await sendAudioSticker(socket, from, stickerBuffer, true, audioMessage);
        clearSession(sessionKey);
        await react('✅');
        return;
      }

      clearSession(sessionKey);
      const timer = setTimeout(() => {
        if (sessions.has(sessionKey)) {
          sessions.delete(sessionKey);
          socket.sendMessage(from, {
            text: redDragon('AUDIO STICKER', ['Session expired. Send the photo again to create another Audio Sticker.'], footer)
          }, { quoted: msg }).catch(() => {});
        }
      }, SESSION_SECONDS * 1000);
      timer.unref?.();
      sessions.set(sessionKey, {
        stickerBuffer,
        isAnimated: animated,
        pack,
        author,
        expiresAt: Date.now() + SESSION_SECONDS * 1000,
        processing: false,
        timer
      });
      return reply(
        'Photo sticker prepared.\\n\\n' +
        '*Pack:* ' + pack + '\\n' +
        '*Author:* ' + author + '\\n' +
        '*Audio limit:* 25 seconds\\n' +
        '*Session:* 60 seconds\\n\\n' +
        'Now reply to an MP3 or voice note with .audiosticker. Use .audiosticker cancel to stop.'
      );
    } catch (error) {
      console.error('[REDDRAGON AUDIO STICKER]', error);
      await react('❌');
      return reply('Failed to process media: ' + String(error?.message || error).slice(0, 140));
    }
  }
};
