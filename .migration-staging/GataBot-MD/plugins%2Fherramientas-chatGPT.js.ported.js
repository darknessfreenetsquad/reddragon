'use strict';

const axios = require('axios');
const path = require('path');
const responseStylePath = __dirname.includes(`${path.sep}.migration-staging${path.sep}`)
  ? '../../lib/response-style'
  : '../lib/response-style';
const { redDragon } = require(path.resolve(__dirname, responseStylePath));

// Reuse the AI endpoint already used by REDDRAGON's active AI plugin.
const AI_URL = process.env.REDDRAGON_AI_URL || 'https://ab-llama-ai.abrahamdw882.workers.dev/';
const MAX_QUESTION_LENGTH = 4000;
const MAX_ANSWER_LENGTH = 3500;

module.exports = {
  // `ai` is already registered by the active AI plugin; `ai2` is its safe alternate.
  commands: ['openai', 'chatgpt', 'ia', 'openai2', 'chatgpt2', 'ia2', 'ai2'],

  async run(ctx) {
    const { socket, from, msg, args = [], footer } = ctx;
    const question = args.join(' ').trim();

    if (!question) {
      await socket.sendMessage(from, {
        text: redDragon('CHATGPT', [
          'Send a question or instruction after the command.',
          `Example: ${ctx.prefix || '.'}chatgpt Recommend ten action movies.`
        ], footer)
      }, { quoted: msg });
      return;
    }

    if (question.length > MAX_QUESTION_LENGTH) {
      await socket.sendMessage(from, {
        text: redDragon('CHATGPT', [`Please keep your question under ${MAX_QUESTION_LENGTH} characters.`], footer)
      }, { quoted: msg });
      return;
    }

    try {
      await socket.sendMessage(from, { react: { text: '🤖', key: msg?.key } }).catch(() => {});

      const response = await axios.get(AI_URL, {
        params: { q: question },
        timeout: 30000,
        maxContentLength: 1024 * 1024
      });
      const answer = response.data?.response ?? response.data?.data;

      if (typeof answer !== 'string' || !answer.trim()) {
        await socket.sendMessage(from, {
          text: redDragon('CHATGPT', ['The AI service returned no answer. Please try again later.'], footer)
        }, { quoted: msg });
        return;
      }

      const trimmedAnswer = answer.trim();
      await socket.sendMessage(from, {
        text: `${trimmedAnswer.slice(0, MAX_ANSWER_LENGTH)}${trimmedAnswer.length > MAX_ANSWER_LENGTH ? '…' : ''}\n\n${footer || '> REDDRAGON'}`
      }, { quoted: msg });
    } catch (error) {
      console.error('[CHATGPT] Request failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('CHATGPT ERROR', ['The AI service could not respond. Please try again later.'], footer)
      }, { quoted: msg });
    }
  }
};
