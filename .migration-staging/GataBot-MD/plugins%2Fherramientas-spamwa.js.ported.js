'use strict';

let redDragon;
try {
  ({ redDragon } = require('../lib/response-style'));
} catch {
  // The staged file sits one directory deeper than its eventual plugins/ location.
  ({ redDragon } = require('../../lib/response-style'));
}

const COOLDOWN_MS = 2 * 60 * 60 * 1000;
const MAX_MESSAGES = 10;
const MESSAGE_INTERVAL_MS = 10_000;
const lastRunByOwner = new Map();

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function themedReply(title, lines, prefix) {
  return redDragon(title, lines, prefix);
}

async function reply(ctx, title, lines) {
  const options = ctx.msg ? { quoted: ctx.msg } : undefined;
  await ctx.socket.sendMessage(ctx.from, {
    text: themedReply(title, lines, ctx.prefix)
  }, options);
}

module.exports = {
  commands: ['spam', 'spamwa'],

  async run(ctx) {
    const { socket, from, args, prefix = '.', isOwner } = ctx;

    if (!isOwner) {
      return reply(ctx, 'Owner only', ['This direct-message test command is restricted to the bot owner.']);
    }
    if (!socket || typeof socket.sendMessage !== 'function' || !from) {
      return;
    }

    const now = Date.now();
    const lastRun = lastRunByOwner.get(from) || 0;
    if (now - lastRun < COOLDOWN_MS) {
      const remainingMinutes = Math.ceil((COOLDOWN_MS - (now - lastRun)) / 60_000);
      return reply(ctx, 'Cooldown active', [`Try again in about ${remainingMinutes} minute(s).`]);
    }

    const input = Array.isArray(args) ? args.join(' ') : String(args || '');
    const [rawNumber = '', rawMessage = '', rawCount = ''] = input.split('|');
    const number = rawNumber.replace(/\D/g, '');
    const message = rawMessage.trim();
    const count = rawCount.trim() ? Number(rawCount.trim()) : MAX_MESSAGES;

    if (!/^\d{7,15}$/.test(number) || !message || !Number.isInteger(count) || count < 1 || count > MAX_MESSAGES) {
      return reply(ctx, 'Usage', [
        `Format: ${prefix}spamwa number|message|count`,
        `Use one phone number with 7–15 digits and a count from 1 to ${MAX_MESSAGES}.`,
        `Example: ${prefix}spamwa 15551234567|Test message|2`
      ]);
    }

    const recipient = `${number}@s.whatsapp.net`;
    const jid = from.endsWith('@s.whatsapp.net') ? from : `${from}@s.whatsapp.net`;
    if (recipient === jid) {
      return reply(ctx, 'Invalid recipient', ['Choose a recipient other than the bot owner.']);
    }

    // Apply the cooldown before sending so a partial failure cannot be retried as a burst.
    lastRunByOwner.set(from, now);
    let sent = 0;
    try {
      for (let index = 0; index < count; index += 1) {
        if (index > 0) await delay(MESSAGE_INTERVAL_MS);
        await socket.sendMessage(recipient, { text: message });
        sent += 1;
      }
    } catch (error) {
      return reply(ctx, 'Send stopped', [
        `Sent ${sent} of ${count} message(s); the remaining sends were stopped after an error.`
      ]);
    }

    return reply(ctx, 'Send complete', [
      `Sent ${sent} message(s) to the requested number.`,
      `A two-hour cooldown is now active. This command is owner-only and capped at ${MAX_MESSAGES} messages.`
    ]);
  }
};
