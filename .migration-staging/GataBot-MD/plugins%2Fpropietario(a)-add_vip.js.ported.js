'use strict';

const { redDragon } = require('../lib/response-style');

const COMMAND_UNITS = {
  addprem: { label: 'hour(s)', milliseconds: 60 * 60 * 1000 },
  userpremium: { label: 'hour(s)', milliseconds: 60 * 60 * 1000 },
  addprem2: { label: 'day(s)', milliseconds: 24 * 60 * 60 * 1000 },
  userpremium2: { label: 'day(s)', milliseconds: 24 * 60 * 60 * 1000 },
  addprem3: { label: 'week(s)', milliseconds: 7 * 24 * 60 * 60 * 1000 },
  userpremium3: { label: 'week(s)', milliseconds: 7 * 24 * 60 * 60 * 1000 },
  addprem4: { label: 'month(s)', milliseconds: 30.4375 * 24 * 60 * 60 * 1000 },
  userpremium4: { label: 'month(s)', milliseconds: 30.4375 * 24 * 60 * 60 * 1000 }
};

function findContextInfo(message, depth = 0) {
  if (!message || typeof message !== 'object' || depth > 6) return {};
  if (message.extendedTextMessage?.contextInfo) return message.extendedTextMessage.contextInfo;

  for (const value of Object.values(message)) {
    if (!value || typeof value !== 'object') continue;
    const nested = value.message && typeof value.message === 'object' ? value.message : value;
    const contextInfo = findContextInfo(nested, depth + 1);
    if (contextInfo.mentionedJid?.length || contextInfo.participant) return contextInfo;
  }
  return {};
}

function findMessageText(message, depth = 0) {
  if (!message || typeof message !== 'object' || depth > 6) return '';
  for (const key of ['conversation', 'text', 'caption']) {
    if (typeof message[key] === 'string') return message[key];
  }
  for (const value of Object.values(message)) {
    if (!value || typeof value !== 'object') continue;
    const nested = value.message && typeof value.message === 'object' ? value.message : value;
    const text = findMessageText(nested, depth + 1);
    if (text) return text;
  }
  return '';
}

function getCommand(ctx) {
  const explicit = String(ctx.command || ctx.matchedCommand || '').replace(/^\//, '').toLowerCase();
  if (COMMAND_UNITS[explicit]) return explicit;

  const text = findMessageText(ctx.msg?.message);
  const prefix = String(ctx.prefix || '.');
  const firstToken = text.startsWith(prefix) ? text.slice(prefix.length).trim().split(/\s+/, 1)[0] : '';
  return String(firstToken || '').toLowerCase();
}

function validUserJid(jid) {
  return typeof jid === 'string' && (jid.endsWith('@s.whatsapp.net') || jid.endsWith('@lid'));
}

function formatDuration(milliseconds) {
  const hours = Math.floor(milliseconds / (60 * 60 * 1000));
  const days = Math.floor(hours / 24);
  const weeks = Math.floor(days / 7);
  const months = Math.floor(milliseconds / (30.4375 * 24 * 60 * 60 * 1000));
  if (months >= 1) return `${months} month(s)`;
  if (weeks >= 1) return `${weeks} week(s)`;
  if (days >= 1) return `${days} day(s)`;
  if (hours >= 1) return `${hours} hour(s)`;
  return `${Math.max(1, Math.ceil(milliseconds / 60000))} minute(s)`;
}

module.exports = {
  commands: Object.keys(COMMAND_UNITS),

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
        text: redDragon('PREMIUM ACCESS', ['Only the bot owner can grant premium time.'], footer)
      }, { quoted: msg });
      return;
    }

    const command = getCommand(ctx);
    const unit = COMMAND_UNITS[command];
    if (!unit) {
      await socket.sendMessage(from, {
        text: redDragon('PREMIUM ACCESS', ['Could not determine the requested duration command. Please retry using the command alias that was invoked.'], footer)
      }, { quoted: msg });
      return;
    }

    const messageContext = findContextInfo(msg?.message);
    const groupChat = Boolean(isGroup || String(from || '').endsWith('@g.us'));
    const target = groupChat
      ? (messageContext.mentionedJid?.[0] || messageContext.participant || '')
      : String(from || '');

    if (!validUserJid(target)) {
      await socket.sendMessage(from, {
        text: redDragon('PREMIUM ACCESS', [
          'Mention a user or reply to their message in a group. In a private chat, the command applies to that chat user.',
          `Usage: ${prefix}${command} <user mention or reply> <amount>`
        ], footer)
      }, { quoted: msg });
      return;
    }

    const values = Array.isArray(args) ? args.map(value => String(value)) : String(args || '').split(/\s+/);
    const amountToken = values.find(value => /^\d+(?:\.\d+)?$/.test(value));
    const amount = Number(amountToken);
    if (!Number.isFinite(amount) || amount <= 0) {
      await socket.sendMessage(from, {
        text: redDragon('PREMIUM ACCESS', [
          'Provide a positive numeric amount.',
          `Usage: ${prefix}${command} <user mention or reply> <amount>`
        ], footer)
      }, { quoted: msg });
      return;
    }

    const durationMs = amount * unit.milliseconds;
    const tenYearsMs = 10 * 365.25 * 24 * 60 * 60 * 1000;
    if (!Number.isFinite(durationMs) || durationMs > tenYearsMs) {
      await socket.sendMessage(from, {
        text: redDragon('PREMIUM ACCESS', ['A single grant cannot exceed ten years.'], footer)
      }, { quoted: msg });
      return;
    }

    if (typeof getUserConfig !== 'function' || typeof setUserConfig !== 'function') {
      await socket.sendMessage(from, {
        text: redDragon('PREMIUM ACCESS', ['Premium storage is unavailable; no entitlement was changed.'], footer)
      }, { quoted: msg });
      return;
    }

    const config = await getUserConfig() || {};
    const premiumUsers = config.PREMIUM_USERS && typeof config.PREMIUM_USERS === 'object'
      ? { ...config.PREMIUM_USERS }
      : {};
    const previous = premiumUsers[target] && typeof premiumUsers[target] === 'object'
      ? premiumUsers[target]
      : {};
    const now = Date.now();
    const previousExpiry = Number(previous.premiumTime) || 0;
    const premiumTime = Math.max(now, previousExpiry) + durationMs;

    premiumUsers[target] = {
      ...previous,
      premium: true,
      premiumTime
    };
    await setUserConfig({ ...config, PREMIUM_USERS: premiumUsers });

    const expiry = new Date(premiumTime).toISOString();
    await socket.sendMessage(from, {
      text: redDragon('PREMIUM ACCESS UPDATED', [
        `User: ${target}`,
        `Added: ${amount} ${unit.label}`,
        `Total remaining: ${formatDuration(premiumTime - now)}`,
        `Expires: ${expiry}`,
        'The grant was saved in the PREMIUM_USERS config registry.'
      ], footer)
    }, { quoted: msg });
  }
};
