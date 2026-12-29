'use strict';

const { redDragon } = require('../lib/response-style');

const MAX_GRANT = 1_000_000;
const MAX_STORED_USERS = 5_000;
const COMMANDS = ['anadirdiamantes', 'dardiamantes', 'dardiamante'];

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
  const token = values.map(value => String(value)).find(value => /^\d+$/.test(value));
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
        text: redDragon('DIAMOND BALANCE', ['Only the bot owner can grant diamonds.'], footer)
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
          `Usage: ${prefix}anadirdiamantes @user <amount>`
        ], footer)
      }, { quoted: msg });
      return;
    }

    const amount = readAmount(args);
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > MAX_GRANT) {
      await socket.sendMessage(from, {
        text: redDragon('DIAMOND BALANCE', [`Enter a whole-number grant from 1 to ${MAX_GRANT}.`], footer)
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
      if (!Object.prototype.hasOwnProperty.call(balances, target) && Object.keys(balances).length >= MAX_STORED_USERS) {
        await socket.sendMessage(from, {
          text: redDragon('DIAMOND BALANCE', ['The balance registry is full; no balance was changed.'], footer)
        }, { quoted: msg });
        return;
      }

      const previous = Object.prototype.hasOwnProperty.call(balances, target) ? balances[target] : 0;
      if (!Number.isSafeInteger(previous) || previous < 0 || previous + amount > Number.MAX_SAFE_INTEGER) {
        throw new Error('The recipient balance cannot be safely updated.');
      }

      balances[target] = previous + amount;
      await setUserConfig({ ...config, DIAMOND_BALANCES: balances });

      await socket.sendMessage(from, {
        text: redDragon('DIAMONDS ADDED', [
          `Recipient: ${target}`,
          `Added: ${amount} diamond(s)`,
          `New balance: ${balances[target]}`
        ], footer),
        mentions: [target]
      }, { quoted: msg });
    } catch (error) {
      console.error('Diamond balance update failed:', error);
      await socket.sendMessage(from, {
        text: redDragon('DIAMOND BALANCE', ['The grant could not be saved. No success was reported.'], footer)
      }, { quoted: msg });
    }
  }
};
