'use strict';

const axios = require('axios');

const AI_ENDPOINT = 'https://ab-llama-ai.abrahamdw882.workers.dev/';
const MAX_PROMPT_LENGTH = 4000;
const MAX_ANSWER_LENGTH = 3500;

function extractAnswer(data) {
  if (typeof data === 'string' && data.trim()) return data.trim();
  const candidates = [
    data?.response,
    data?.data,
    data?.answer,
    data?.result,
    data?.message,
    data?.data?.response,
    data?.data?.answer,
    data?.result?.response,
    data?.result?.answer
  ];
  for (const value of candidates) {
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (value && typeof value === 'object') {
      const nested = value.response || value.answer || value.text || value.message;
      if (typeof nested === 'string' && nested.trim()) return nested.trim();
    }
  }
  return null;
}

async function askXliconAI(prompt) {
  const question = String(prompt || '').trim().slice(0, MAX_PROMPT_LENGTH);
  if (!question) throw new Error('Please enter a question.');
  const response = await axios.get(AI_ENDPOINT, {
    params: { q: question },
    timeout: 45000,
    validateStatus: () => true,
    headers: {
      Accept: 'application/json, text/plain, */*',
      'User-Agent': 'RedDragon-WhatsApp-Bot/1.0'
    }
  });
  if (response.status >= 400) {
    throw new Error(`XLICON AI API returned HTTP ${response.status}`);
  }
  const answer = extractAnswer(response.data);
  if (!answer) throw new Error('XLICON AI returned an empty or unrecognized response.');
  return answer.slice(0, MAX_ANSWER_LENGTH);
}

async function saveToggle(ctx, key, enabled, title) {
  if (!ctx.isOwner) {
    await ctx.socket.sendMessage(ctx.from, {
      text: `❌ Only the bot owner can change ${title}.`
    }, { quoted: ctx.msg });
    return;
  }
  const saved = await ctx.getUserConfig() || {};
  saved[key] = enabled;
  await ctx.setUserConfig(saved);
  await ctx.socket.sendMessage(ctx.from, {
    text: `🤖 *${title.toUpperCase()}*\\nStatus: *${enabled ? 'ON ✅' : 'OFF ❌'}*`
  }, { quoted: ctx.msg });
}

module.exports = {
  commands: ['ai', 'ask', 'autoreply'],
  askXliconAI,
  async run(ctx) {
    const { socket, from, msg, args, footer, getUserConfig, command } = ctx;
    const action = String(args?.[0] || '').toLowerCase();

    if (command === 'autoreply') {
      if (action === 'on' || action === 'off') {
        await saveToggle(ctx, 'AUTO_REPLY_ENABLED', action === 'on', 'Automatic replies');
        return;
      }
      const saved = await getUserConfig() || {};
      await socket.sendMessage(from, {
        text: `💬 *AUTO REPLY*\\nStatus: *${saved.AUTO_REPLY_ENABLED === false ? 'OFF ❌' : 'ON ✅'}*\\nUsage: .autoreply on / .autoreply off`
      }, { quoted: msg });
      return;
    }

    if (action === 'on' || action === 'off') {
      await saveToggle(ctx, 'AI_ENABLED', action === 'on', 'XLICON AI');
      return;
    }

    const saved = await getUserConfig() || {};
    if (saved.AI_ENABLED === false) {
      await socket.sendMessage(from, {
        text: '❌ XLICON AI is OFF. The owner can enable it with .ai on.'
      }, { quoted: msg });
      return;
    }

    const prompt = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
    if (!prompt) {
      await socket.sendMessage(from, {
        text: '🤖 *RED DRAGON AI*\\nUsage: .ai <question>\\nOwner controls: .ai on / .ai off\\nAuto replies: .autoreply on / .autoreply off'
      }, { quoted: msg });
      return;
    }

    // No composing/typing presence and no typing simulation are sent.
    try {
      const answer = await askXliconAI(prompt);
      await socket.sendMessage(from, {
        text: answer + (footer ? '\\n\\n' + footer : '')
      }, { quoted: msg });
    } catch (error) {
      console.error('[XLICON AI] Request failed:', error.message);
      await socket.sendMessage(from, {
        text: '❌ XLICON AI could not answer right now. ' + error.message
      }, { quoted: msg });
    }
  }
};
