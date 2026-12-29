'use strict';

const axios = require('axios');
const path = require('path');
const responseStylePath = __dirname.includes(`${path.sep}.migration-staging${path.sep}`)
  ? '../../lib/response-style'
  : '../lib/response-style';
const { redDragon } = require(path.resolve(__dirname, responseStylePath));

// Reuse REDDRAGON's existing AI and text-to-speech providers only.
const AI_URL = process.env.REDDRAGON_AI_URL || 'https://ab-llama-ai.abrahamdw882.workers.dev/';
const TTS_URL = process.env.REDDRAGON_TTS_URL || 'https://ab-text-voice.abrahamdw882.workers.dev/';
const MAX_QUESTION_LENGTH = 1500;
const MAX_ANSWER_LENGTH = 1400;

module.exports = {
  commands: [
    'openaivoz', 'chatgptvoz', 'iavoz', 'aivoice', 'robotvoz',
    'openai2voz', 'chatgpt2voz', 'ia2voz', 'robot2voz'
  ],

  async run(ctx) {
    const { socket, from, msg, args = [], prefix = '.', footer } = ctx;
    const question = args.join(' ').trim();

    if (!question) {
      await socket.sendMessage(from, {
        text: redDragon('AI VOICE', [
          'Send a question or instruction after the command.',
          `Example: ${prefix}chatgptvoz Recommend ten action movies.`
        ], footer)
      }, { quoted: msg });
      return;
    }

    if (question.length > MAX_QUESTION_LENGTH) {
      await socket.sendMessage(from, {
        text: redDragon('AI VOICE', [
          `Please keep your question under ${MAX_QUESTION_LENGTH} characters.`
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      await socket.sendMessage(from, { react: { text: '🤖', key: msg?.key } }).catch(() => {});

      const prompt = [
        'Answer the following request helpfully, clearly, and accurately in Spanish.',
        'Be concise enough for a spoken response. Do not claim to perform actions.',
        '',
        `User request: ${question}`
      ].join('\n');
      const aiResponse = await axios.get(AI_URL, {
        params: { q: prompt },
        timeout: 30000,
        maxContentLength: 1024 * 1024
      });
      const answer = aiResponse.data?.response ?? aiResponse.data?.data;

      if (typeof answer !== 'string' || !answer.trim()) {
        await socket.sendMessage(from, {
          text: redDragon('AI VOICE', ['The AI service returned no answer. Please try again later.'], footer)
        }, { quoted: msg });
        return;
      }

      const spokenText = answer.trim().slice(0, MAX_ANSWER_LENGTH);
      const speechResponse = await axios.get(TTS_URL, {
        params: { q: spokenText, voicename: 'jane' },
        timeout: 45000,
        maxContentLength: 1024 * 1024
      });
      const audioUrl = speechResponse.data?.url ||
        speechResponse.data?.audio ||
        speechResponse.data?.result?.url;

      if (typeof audioUrl !== 'string' || !/^https?:\/\//i.test(audioUrl)) {
        throw new Error('The speech service did not return a valid audio link.');
      }

      await socket.sendMessage(from, {
        audio: { url: audioUrl },
        mimetype: 'audio/mpeg',
        fileName: 'RedDragon-AI-Voice.mp3',
        ptt: false
      }, { quoted: msg });
    } catch (error) {
      console.error('[AI VOICE] Request failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('AI VOICE ERROR', [
          'The AI or speech service could not respond. Please try again later.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
