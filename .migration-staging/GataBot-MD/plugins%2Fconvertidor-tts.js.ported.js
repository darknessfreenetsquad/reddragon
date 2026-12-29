'use strict';

const gtts = require('node-gtts');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const DEFAULT_LANGUAGE = 'es';
const MAX_TEXT_LENGTH = 1500;

async function createSpeech(text, language = DEFAULT_LANGUAGE) {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'reddragon-tts-'));
  const audioPath = path.join(tempDir, 'speech.wav');

  try {
    await new Promise((resolve, reject) => {
      try {
        gtts(language).save(audioPath, text, (error) => {
          if (error) reject(error);
          else resolve();
        });
      } catch (error) {
        reject(error);
      }
    });

    return await fs.readFile(audioPath);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

function getQuotedText(msg) {
  if (typeof msg?.quoted?.text === 'string') return msg.quoted.text;

  const content = msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage;
  if (typeof content?.conversation === 'string') return content.conversation;
  if (typeof content?.extendedTextMessage?.text === 'string') return content.extendedTextMessage.text;
  if (typeof content?.imageMessage?.caption === 'string') return content.imageMessage.caption;
  if (typeof content?.videoMessage?.caption === 'string') return content.videoMessage.caption;
  return '';
}

async function sendText(ctx, text) {
  const options = ctx.msg?.key ? { quoted: ctx.msg } : undefined;
  await ctx.socket.sendMessage(ctx.from, { text }, options);
}

async function run(ctx) {
  const args = Array.isArray(ctx.args) ? ctx.args.map((item) => String(item)) : [];
  let language = DEFAULT_LANGUAGE;
  let text;

  if (args[0] && args[0].length === 2) {
    language = args[0].toLowerCase();
    text = args.slice(1).join(' ');
  } else {
    text = args.join(' ');
  }

  if (!text) text = getQuotedText(ctx.msg);
  text = String(text || '').trim();

  if (!text) {
    const commandPrefix = `${ctx.prefix || ''}tts`;
    await sendText(ctx, `Provide text or reply to a message with text. Example: ${commandPrefix} en Hello there.`);
    return;
  }

  if (text.length > MAX_TEXT_LENGTH) {
    await sendText(ctx, `Text is too long. Please keep it to ${MAX_TEXT_LENGTH} characters or fewer.`);
    return;
  }

  let audio;
  try {
    audio = await createSpeech(text, language);
  } catch (error) {
    if (language === DEFAULT_LANGUAGE) {
      await sendText(ctx, 'Text-to-speech failed. Please try again later.');
      return;
    }

    try {
      audio = await createSpeech(text, DEFAULT_LANGUAGE);
      await sendText(ctx, 'The requested language was unavailable; the audio is in Spanish.');
    } catch (fallbackError) {
      await sendText(ctx, 'Text-to-speech failed. Please try again later.');
      return;
    }
  }

  const options = ctx.msg?.key ? { quoted: ctx.msg } : undefined;
  await ctx.socket.sendMessage(ctx.from, {
    audio,
    mimetype: 'audio/wav',
    ptt: false,
  }, options);
}

module.exports = {
  commands: ['tts', 'gtts', 'totts'],
  async run(ctx) {
    return run(ctx);
  },
};
