'use strict';

const { redDragon } = require('../lib/response-style');

const ANSWER_PATTERN = /^-?\d+(?:\.\d+)?$/;
const QUESTION_PATTERN = /^(?:𝘾𝙪𝙖𝙡 𝙚𝙨 𝙚𝙡 𝙧𝙚𝙨𝙪𝙡𝙩𝙖𝙙𝙤 𝙙𝙚(?=\s|$)|what\s+is\s+the\s+result\s+of\b)/i;

function normalizeJid(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/:\d+(?=@)/, '').toLowerCase();
}

function extractText(message) {
  if (!message || typeof message !== 'object') return '';
  if (typeof message.text === 'string') return message.text;
  const content = message.message || message;
  if (typeof content.conversation === 'string') return content.conversation;
  for (const key of ['extendedTextMessage', 'imageMessage', 'videoMessage', 'documentMessage']) {
    const text = content[key]?.text || content[key]?.caption;
    if (typeof text === 'string') return text;
  }
  return '';
}

function getQuotedInfo(msg) {
  if (msg?.quoted) {
    return {
      id: msg.quoted.id || msg.quoted.key?.id || '',
      sender: msg.quoted.sender || msg.quoted.participant || msg.quoted.key?.participant || '',
      text: extractText(msg.quoted)
    };
  }

  const message = msg?.message || {};
  const contextInfo = Object.values(message).find(value => value?.contextInfo)?.contextInfo;
  if (!contextInfo) return null;
  return {
    id: contextInfo.stanzaId || '',
    sender: contextInfo.participant || '',
    text: extractText(contextInfo.quotedMessage)
  };
}

function formatReply(title, lines, ctx) {
  return redDragon(title, lines, ctx.footer || '');
}

async function send(ctx, title, lines) {
  const text = formatReply(title, lines, ctx);
  await ctx.socket.sendMessage(ctx.from, { text }, { quoted: ctx.msg });
}

module.exports = {
  commands: ['mathanswer'],

  async run(ctx) {
    const { socket, from, msg, args = [] } = ctx;
    const answer = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();

    if (!ANSWER_PATTERN.test(answer)) {
      return send(ctx, 'Math game answer', [
        `Reply to the current math question with ${ctx.prefix || '.'}mathanswer <number>.`
      ]);
    }

    const quoted = getQuotedInfo(msg);
    if (!quoted || !quoted.id || !QUESTION_PATTERN.test(quoted.text)) {
      return send(ctx, 'Math game answer', [
        'Quote the active math question when submitting an answer.'
      ]);
    }

    const game = global.math?.[from];
    if (!Array.isArray(game) || !game[0] || !game[1]) {
      return send(ctx, 'Question already answered', [
        'This math question is no longer active or has already been answered.'
      ]);
    }

    const botJid = normalizeJid(socket?.user?.id || socket?.user?.jid || '');
    if (!botJid || normalizeJid(quoted.sender) !== botJid) return;
    if (String(game[0].id || '') !== String(quoted.id)) return;

    const math = game[1];
    const expectedAnswer = String(math.result ?? '').trim();
    const attemptsLeft = Number(game[2]);

    if (answer === expectedAnswer) {
      const sender = msg?.key?.participant || msg?.key?.remoteJid || msg?.sender;
      const user = global.db?.data?.users?.[sender];
      let balance = Number(user?.money);
      if (!Number.isFinite(balance)) balance = 0;
      const earnedCoins = 500;
      const newBalance = balance + earnedCoins;
      const bonusXp = Number(math.bonus);
      const safeBonusXp = Number.isFinite(bonusXp) && bonusXp > 0 ? bonusXp : 0;

      if (user) {
        user.money = newBalance;
        const currentXp = Number(user.exp);
        user.exp = (Number.isFinite(currentXp) ? currentXp : 0) + safeBonusXp;
      }

      await send(ctx, 'Correct answer', [
        'Well done! You solved the math question.',
        `XP earned: ${safeBonusXp}`,
        `Coins earned: ${user ? earnedCoins : 0}`,
        ...(user ? [`New coin balance: ${newBalance}`] : ['Your user profile is not available, so no coins or XP were credited.'])
      ]);

      if (game[3]) clearTimeout(game[3]);
      delete global.math[from];
      return;
    }

    const remaining = Number.isFinite(attemptsLeft) ? Math.max(0, attemptsLeft - 1) : 0;
    game[2] = remaining;

    if (remaining === 0) {
      await send(ctx, 'No attempts remaining', [
        `The correct answer was: ${expectedAnswer}`
      ]);
      if (game[3]) clearTimeout(game[3]);
      delete global.math[from];
      return;
    }

    await send(ctx, 'Incorrect answer', [
      `Attempts remaining: ${remaining}`
    ]);
  }
};
