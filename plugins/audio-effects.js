'use strict';
const { readMedia } = require('./converter');
const { ffmpeg } = require('../lib/converter');
const { redDragon } = require('../lib/response-style');
const EFFECTS = {
  bass: ['-af', 'bass=g=10'],
  deep: ['-af', 'asetrate=44100*0.82,aresample=44100,atempo=1.08'],
  nightcore: ['-af', 'asetrate=44100*1.25,aresample=44100,atempo=0.92'],
  slow: ['-af', 'atempo=0.75'],
  fast: ['-af', 'atempo=1.25'],
  reverse: ['-af', 'areverse'],
  robot: ['-af', 'tremolo=f=35:d=0.8,aecho=0.8:0.88:6:0.4'],
  blown: ['-af', 'volume=2.5,alimiter=limit=0.95'],
  smooth: ['-af', 'lowpass=f=3000,highpass=f=120'],
  tupai: ['-af', 'asetrate=44100*1.35,aresample=44100,atempo=0.9']
};
module.exports = {
  commands: Object.keys(EFFECTS).concat(['audioeffect']),
  async run(ctx) {
    const { socket, from, msg, command, footer } = ctx;
    if (command === 'audioeffect') {
      await socket.sendMessage(from, { text: redDragon('AUDIO EFFECTS', ['Reply to audio or video with one of these commands:', ...Object.keys(EFFECTS).map(name => '.' + name)], footer) }, { quoted: msg });
      return;
    }
    try {
      const media = await readMedia(msg);
      if (!media.mime.startsWith('audio/') && !media.mime.startsWith('video/')) throw new Error('Reply to an audio or video message.');
      const ext = media.mime.includes('webm') ? 'webm' : media.mime.includes('ogg') || media.mime.includes('opus') ? 'ogg' : media.mime.includes('mp4') ? 'mp4' : media.mime.includes('mpeg') || media.mime.includes('mp3') ? 'mp3' : media.mime.includes('wav') ? 'wav' : 'bin';
      const output = await ffmpeg(media.buffer, [...EFFECTS[command], '-vn', '-c:a', 'libopus', '-b:a', '96k', '-f', 'ogg'], ext, 'ogg');
      await socket.sendMessage(from, { audio: output, mimetype: 'audio/ogg; codecs=opus', ptt: false, fileName: 'RedDragon-' + command + '.ogg', caption: redDragon('AUDIO EFFECT', ['Effect: ' + command, 'Processed successfully.'], footer) }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('AUDIO EFFECT ERROR', [error.message || 'Could not process this audio.'], footer) }, { quoted: msg });
    }
  }
};
