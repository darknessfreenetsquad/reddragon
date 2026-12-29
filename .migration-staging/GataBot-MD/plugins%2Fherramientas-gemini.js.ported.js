'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

const GEMINI_URL = 'https://apis-starlights-team.koyeb.app/starlight/gemini';
const MAX_PROMPT_LENGTH = 4000;
const MAX_RESPONSE_LENGTH = 3500;

module.exports = {
  commands: ['bard', 'gemini'],
  async run(ctx) {
    const { socket, from, msg, args = [], prefix = '.', footer } = ctx;
    const prompt = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();

    if (!prompt) {
      await socket.sendMessage(from, {
        text: redDragon('BARD / GEMINI', [
          `Usage: ${prefix}gemini <question or instruction>`,
          `Example: ${prefix}bard Recommend a top 10 list of action movies`,
          `Example: ${prefix}gemini Write JavaScript code for a card game`
        ], footer)
      }, { quoted: msg });
      return;
    }

    if (prompt.length > MAX_PROMPT_LENGTH) {
      await socket.sendMessage(from, {
        text: redDragon('BARD / GEMINI', [`Please keep your prompt to ${MAX_PROMPT_LENGTH} characters or fewer.`], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const response = await axios.get(GEMINI_URL, {
        params: { text: prompt },
        timeout: 30000,
        maxContentLength: 1024 * 1024
      });
      const answer = response.data?.result;

      if (typeof answer !== 'string' || !answer.trim()) {
        await socket.sendMessage(from, {
          text: redDragon('BARD / GEMINI', ['The AI service returned no answer. Please try again later.'], footer)
        }, { quoted: msg });
        return;
      }

      const normalizedAnswer = answer.trim();
      const shortenedAnswer = normalizedAnswer.length > MAX_RESPONSE_LENGTH
        ? `${normalizedAnswer.slice(0, MAX_RESPONSE_LENGTH - 1).trimEnd()}…`
        : normalizedAnswer;
      await socket.sendMessage(from, {
        text: redDragon('BARD / GEMINI RESPONSE', [shortenedAnswer], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[BARD / GEMINI] Request failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('BARD / GEMINI ERROR', ['The AI service could not be reached. Please try again shortly.'], footer)
      }, { quoted: msg });
    }
  }
};
