'use strict';

const axios = require('axios');

const API_URL = 'https://api-abztech.apps.mistral.run/ai/claude';
const API_TIMEOUT = 30000;
const MAX_PROMPT_LENGTH = 4000;
const MAX_ANSWER_LENGTH = 3500;

async function askClaude(prompt) {
  const question = String(prompt || '').trim().slice(0, MAX_PROMPT_LENGTH);
  if (!question) throw new Error('Please send a question for Claude.');

  const response = await axios.get(API_URL, {
    params: { q: question },
    timeout: API_TIMEOUT,
    validateStatus: () => true,
    headers: { Accept: 'application/json', 'User-Agent': 'RedDragon-WhatsApp-Bot/1.0' }
  });

  const data = response.data;
  if (response.status >= 400 || data?.status === false) {
    throw new Error(data?.message || data?.error || `Claude API returned HTTP ${response.status}.`);
  }

  const answer = [
    data?.answer,
    data?.response,
    data?.result?.answer,
    data?.data?.answer,
    data?.result,
    data?.data
  ].find(value => typeof value === 'string' && value.trim());

  if (!answer) throw new Error('Claude API returned no answer. Expected an answer field.');
  return answer.trim().slice(0, MAX_ANSWER_LENGTH);
}

module.exports = {
  commands: ['ai', 'claude'],
  askClaude,
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const prompt = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
    if (!prompt) {
      await socket.sendMessage(from, {
        text: '🤖 *CLAUDE AI*\nUsage: .ai <question>\nExample: .ai Explain quantum computing simply\n\nYou can also message the bot normally for an automatic reply.'
      }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, { react: { text: '🧠', key: msg.key } });
    try {
      const answer = await askClaude(prompt);
      await socket.sendMessage(from, {
        text: answer + (footer ? '\n\n' + footer : '')
      }, { quoted: msg });
    } catch (error) {
      console.error('[CLAUDE] Request failed:', error.message);
      await socket.sendMessage(from, {
        text: '❌ Claude could not answer right now. ' + error.message
      }, { quoted: msg });
    }
  }
};
