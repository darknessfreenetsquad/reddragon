'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

const DEEPSEEK_URL = 'https://archive-ui.tanakadomp.biz.id/ai/deepseek';
const MAX_PROMPT_LENGTH = 4000;
const MAX_REPLY_LENGTH = 3500;

module.exports = {
  commands: ['deepseek', 'ia3'],
  async run(ctx) {
    const { socket, from, msg, args = [], footer } = ctx;
    const prompt = args.join(' ').trim();

    if (!prompt) {
      await socket.sendMessage(from, {
        text: redDragon('DEEPSEEK AI', [
          'Usage: .deepseek <question>',
          'Example: .deepseek Explain how solar panels work.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    if (prompt.length > MAX_PROMPT_LENGTH) {
      await socket.sendMessage(from, {
        text: redDragon('DEEPSEEK AI', [`Please keep your question under ${MAX_PROMPT_LENGTH} characters.`], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const response = await axios.get(DEEPSEEK_URL, {
        params: { text: prompt },
        timeout: 30000,
        maxContentLength: 1024 * 1024
      });
      const answer = response.data?.result;

      if (typeof answer !== 'string' || !answer.trim()) {
        await socket.sendMessage(from, {
          text: redDragon('DEEPSEEK AI', ['The AI service returned no usable response. Please try again later.'], footer)
        }, { quoted: msg });
        return;
      }

      const trimmedAnswer = answer.trim();
      const clippedAnswer = trimmedAnswer.slice(0, MAX_REPLY_LENGTH);
      await socket.sendMessage(from, {
        text: redDragon('DEEPSEEK AI', [
          `${clippedAnswer}${trimmedAnswer.length > MAX_REPLY_LENGTH ? '…' : ''}`
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[DeepSeek] Request failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('DEEPSEEK AI ERROR', ['The AI service failed to respond. Please try again later.'], footer)
      }, { quoted: msg });
    }
  }
};
