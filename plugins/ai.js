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

  const candidates = [
    data?.answer, data?.response, data?.result?.answer,
    data?.data?.answer, data?.result, data?.data
  ];
  const answer = candidates.find(value => typeof value === 'string' && value.trim());
  if (!answer) throw new Error('Claude API returned no answer. Expected an answer field.');
  return answer.trim().slice(0, MAX_ANSWER_LENGTH);
}

async function saveToggle(ctx, key, enabled, title) {
  if (!ctx.isOwner) {
    await ctx.socket.sendMessage(ctx.from, { text: `❌ Only the bot owner can change ${title}.` }, { quoted: ctx.msg });
    return;
  }
  const saved = await ctx.getUserConfig() || {};
  saved[key] = enabled;
  await ctx.setUserConfig(saved);
  await ctx.socket.sendMessage(ctx.from, {
    text: `🤖 *${title.toUpperCase()}*\nStatus: *${enabled ? 'ON ✅' : 'OFF ❌'}*`
  }, { quoted: ctx.msg });
}

module.exports = {
  commands: ['ai', 'claude', 'autoreply'],
  askClaude,
  async run(ctx) {
    const { socket, from, msg, args, footer, isOwner, getUserConfig, setUserConfig, command } = ctx;
    const action = String(args?.[0] || '').toLowerCase();

    if (command === 'autoreply') {
      if (action === 'on' || action === 'off') {
        await saveToggle(ctx, 'AUTO_REPLY_ENABLED', action === 'on', 'Automatic replies');
        return;
      }
      const saved = await getUserConfig() || {};
      await socket.sendMessage(from, {
        text: `💬 *AUTO REPLY*\nStatus: *${saved.AUTO_REPLY_ENABLED === false ? 'OFF ❌' : 'ON ✅'}*\nUsage: .autoreply on / .autoreply off`
      }, { quoted: msg });
      return;
    }

    if (action === 'on' || action === 'off') {
      await saveToggle(ctx, 'AI_ENABLED', action === 'on', 'Claude AI');
      return;
    }

    const saved = await getUserConfig() || {};
    if (saved.AI_ENABLED === false) {
      await socket.sendMessage(from, { text: '❌ Claude AI is OFF. The owner can enable it with .ai on.' }, { quoted: msg });
      return;
    }

    const prompt = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
    if (!prompt) {
      await socket.sendMessage(from, {
        text: '🤖 *CLAUDE AI*\nUsage: .ai <question>\nOwner controls: .ai on / .ai off\nAuto replies: .autoreply on / .autoreply off'
      }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, { react: { text: '🧠', key: msg.key } });
    try {
      const answer = await askClaude(prompt);
      await socket.sendMessage(from, { text: answer + (footer ? '\n\n' + footer : '') }, { quoted: msg });
    } catch (error) {
      console.error('[CLAUDE] Request failed:', error.message);
      await socket.sendMessage(from, { text: '❌ Claude could not answer right now. ' + error.message }, { quoted: msg });
    }
  }
};
