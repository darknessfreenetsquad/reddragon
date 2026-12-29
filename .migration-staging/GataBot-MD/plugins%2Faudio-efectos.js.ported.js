'use strict';

const fs = require('fs-extra');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const bundledFfmpegPath = require('ffmpeg-static');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const { redDragon } = require('../lib/response-style');

const runFile = promisify(execFile);
const ffmpegPath = process.env.FFMPEG_PATH ||
  (bundledFfmpegPath && fs.existsSync(bundledFfmpegPath) ? bundledFfmpegPath : 'ffmpeg');
const MAX_INPUT_BYTES = 20 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 30 * 1024 * 1024;
const MAX_DURATION_SECONDS = 180;
const FFMPEG_TIMEOUT_MS = 60000;

// Every filter is fixed here; user-controlled text is never passed to a shell.
const EFFECTS = {
  bass: { filter: 'equalizer=f=94:width_type=o:width=2:g=30' },
  blown: { filter: 'acrusher=.1:1:64:0:log' },
  deep: { filter: 'atempo=4/4,asetrate=44500*2/3' },
  earrape: { filter: 'volume=12' },
  fast: { filter: 'atempo=1.63,asetrate=44100' },
  fat: { filter: 'atempo=1.6,asetrate=22100' },
  nightcore: { filter: 'atempo=1.06,asetrate=44100*1.25' },
  reverse: { filter: 'areverse' },
  robot: { filter: "afftfilt=real='hypot(re,im)*sin(0)':imag='hypot(re,im)*cos(0)':win_size=512:overlap=0.75" },
  slow: { filter: 'atempo=0.7,asetrate=44100' },
  // The source used a video-only interpolation filter for this audio command.
  smooth: { filter: 'afftdn=nf=-20' },
  tupai: { filter: 'atempo=0.5,asetrate=65100' },
  squirrel: { filter: 'atempo=0.5,asetrate=65100' },
  chipmunk: { filter: 'atempo=0.5,asetrate=65100' }
};

function unwrapMessage(message) {
  let content = message || {};
  for (let index = 0; index < 5; index += 1) {
    const wrapper = content.ephemeralMessage || content.viewOnceMessage ||
      content.viewOnceMessageV2 || content.documentWithCaptionMessage;
    if (!wrapper?.message) break;
    content = wrapper.message;
  }
  return content;
}

function findAudioMessage(msg) {
  const current = unwrapMessage(msg?.message);
  const contexts = [
    current?.extendedTextMessage?.contextInfo,
    current?.imageMessage?.contextInfo,
    current?.videoMessage?.contextInfo,
    current?.documentMessage?.contextInfo,
    current?.audioMessage?.contextInfo
  ];
  const quoted = contexts.map(context => unwrapMessage(context?.quotedMessage)).find(message => message?.audioMessage);
  if (current?.audioMessage) return current.audioMessage;
  if (quoted?.audioMessage) return quoted.audioMessage;
  return null;
}

async function readAudio(media) {
  const stream = await downloadContentFromMessage(media, 'audio');
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > MAX_INPUT_BYTES) throw new Error('Audio exceeds the 20 MB processing limit.');
    chunks.push(chunk);
  }
  if (!size) throw new Error('The audio message is empty.');
  return Buffer.concat(chunks);
}

async function applyEffect(inputBuffer, command) {
  const effect = EFFECTS[command];
  if (!effect) throw new Error('This audio effect is not supported.');

  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'red-dragon-audio-'));
  const inputPath = path.join(workDir, 'input.audio');
  const outputPath = path.join(workDir, 'output.mp3');
  try {
    await fs.writeFile(inputPath, inputBuffer, { mode: 0o600 });

    // Limit output peaks despite the source's extreme gain and pass arguments
    // directly to FFmpeg without invoking a shell.
    const filter = `${effect.filter},alimiter=limit=0.95`;
    await runFile(ffmpegPath, [
      '-nostdin', '-hide_banner', '-loglevel', 'error', '-y',
      '-i', inputPath,
      '-vn', '-af', filter,
      '-t', String(MAX_DURATION_SECONDS),
      '-codec:a', 'libmp3lame', '-q:a', '4',
      outputPath
    ], { timeout: FFMPEG_TIMEOUT_MS, maxBuffer: 1024 * 1024 });

    const stats = await fs.stat(outputPath);
    if (!stats.size || stats.size > MAX_OUTPUT_BYTES) throw new Error('Processed audio is empty or exceeds the 30 MB output limit.');
    return await fs.readFile(outputPath);
  } finally {
    await fs.remove(workDir).catch(() => {});
  }
}

module.exports = {
  commands: Object.keys(EFFECTS),
  async run(ctx) {
    const { socket, from, msg, command, prefix, footer } = ctx;
    const media = findAudioMessage(msg);
    if (!media) {
      await socket.sendMessage(from, {
        text: redDragon('AUDIO EFFECT', [
          `Reply to an audio message with ${prefix}${command}.`,
          'Available effects: bass, blown, deep, earrape, fast, fat, nightcore, reverse, robot, slow, smooth, tupai, squirrel, chipmunk.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const input = await readAudio(media);
      const output = await applyEffect(input, command);
      await socket.sendMessage(from, {
        audio: output,
        mimetype: 'audio/mpeg',
        ptt: true
      }, { quoted: msg });
    } catch (error) {
      console.error(`[AUDIO EFFECT] ${command} failed:`, error.message);
      await socket.sendMessage(from, {
        text: redDragon('AUDIO EFFECT ERROR', [
          'The audio could not be processed. Reply to a supported audio message and try again.',
          'Audio is limited to 20 MB and three minutes of output per request.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
