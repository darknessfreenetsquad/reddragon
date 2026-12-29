'use strict';

const { redDragon } = require('../lib/response-style');

const MAX_DEDUCTION = 1_000_000;
const COMMANDS = [
  'eliminardiamantes',
  'quitardiamantes',
  'quitardiamante',
  'deldiamante',
  'deldiamantes'
];

function findContextInfo(message, depth = 0) {
  if (!message || typeof message !== 'object' || depth > 7) return {};
  if (message.extendedTextMessage?.contextInfo) return message.extendedTextMessage.contextInfo;

  for (const value of Object.values(message)) {
    if (!value || typeof value !== 'object') continue;
    const nested = value.message && typeof value.message === 'object' ? value.message : value;
    const contextInfo = findContextInfo(nested, depth + 1);
    if (contextInfo.mentionedJid?.length || contextInfo.participant) return contextInfo;
  }
  return {};
}

function validUserJid(jid) {
  return typeof jid === 'string' && (jid.endsWith('@s.whatsapp.net') || jid.endsWith('@lid'));
}

function readAmount(args) {
  const values = Array.isArray(args) ? args : String(args || '').split(/\s+/);
  const token = values.map(value => String(value)).filter(value => /^\d+$/.test(value)).at(-1);
  if (!token) return NaN;
  const amount = Number(token);
  return Number.isSafeInteger(amount) ? amount : NaN;
}

module.exports = {
  commands: COMMANDS,

  async run(ctx) {
    const {
      socket,
      from,
      msg,
      args = [],
      prefix = '.',
      footer,
      isOwner,
      isGroup,
      getUserConfig,
      setUserConfig
    } = ctx;

    if (!isOwner) {
      await socket.sendMessage(from, {
        text: redDragon('DIAMOND BALANCE', ['Only the bot owner can remove diamonds.'], footer)
      }, { quoted: msg });
      return;
    }

    if (!isGroup) {
      await socket.sendMessage(from, {
        text: redDragon('DIAMOND BALANCE', ['Use this command in a group and mention the recipient, or reply to their message.'], footer)
      }, { quoted: msg });
      return;
    }

    const contextInfo = findContextInfo(msg?.message);
    const target = contextInfo.mentionedJid?.[0] || contextInfo.participant || '';
    if (!validUserJid(target)) {
      await socket.sendMessage(from, {
        text: redDragon('DIAMOND BALANCE', [
          'Mention a user or reply to their message to select a recipient.',
          `Usage: ${prefix}deldiamantes @user <amount>`
        ], footer)
      }, { quoted: msg });
      return;
    }

    const amount = readAmount(args);
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > MAX_DEDUCTION) {
      await socket.sendMessage(from, {
        text: redDragon('DIAMOND BALANCE', [`Enter a whole-number deduction from 1 to ${MAX_DEDUCTION}.`], footer)
      }, { quoted: msg });
      return;
    }

    if (typeof getUserConfig !== 'function' || typeof setUserConfig !== 'function') {
      await socket.sendMessage(from, {
        text: redDragon('DIAMOND BALANCE', ['Persistent balance storage is unavailable; no balance was changed.'], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const config = await getUserConfig() || {};
      const existing = config.DIAMOND_BALANCES;
      if (existing !== undefined && (!existing || typeof existing !== 'object' || Array.isArray(existing))) {
        throw new Error('The saved diamond balance registry is invalid.');
      }

      const balances = { ...(existing || {}) };
      const previous = Object.prototype.hasOwnProperty.call(balances, target) ? balances[target] : 0;
      if (!Number.isSafeInteger(previous) || previous < 0) {
        throw new Error('The recipient balance cannot be safely updated.');
      }
      if (previous < amount) {
        await socket.sendMessage(from, {
          text: redDragon('DIAMOND BALANCE', [
            `Recipient: ${target}`,
            `Current balance: ${previous} diamond(s)`,
            'The balance is too low; no diamonds were removed.'
          ], footer),
          mentions: [target]
        }, { quoted: msg });
        return;
      }

      balances[target] = previous - amount;
      await setUserConfig({ ...config, DIAMOND_BALANCES: balances });

      await socket.sendMessage(from, {
        text: redDragon('DIAMONDS REMOVED', [
          `Recipient: ${target}`,
          `Removed: ${amount} diamond(s)`,
          `New balance: ${balances[target]}`
        ], footer),
        mentions: [target]
      }, { quoted: msg });
    } catch (error) {
      console.error('Diamond balance deduction failed:', error);
      await socket.sendMessage(from, {
        text: redDragon('DIAMOND BALANCE', ['The deduction could not be saved. No success was reported.'], footer)
      }, { quoted: msg });
    }
  }
};
