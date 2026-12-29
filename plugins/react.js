'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

const REACT_ENDPOINT = 'https://api.izzxd.my.id/api/whatsapp/reactch';
const REQUEST_TIMEOUT_MS = 20_000;

function normalizeChannelPostUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim().replace(/^<|>$/g, ''));
    const hostname = url.hostname.toLowerCase();
    const isWhatsAppHost = hostname === 'whatsapp.com' || hostname.endsWith('.whatsapp.com');
    const parts = url.pathname.split('/').filter(Boolean);
    if (url.protocol !== 'https:' || !isWhatsAppHost || parts[0]?.toLowerCase() !== 'channel' || parts.length < 2) {
      return null;
    }
    url.hash = '';
    return url.toString();
  } catch (_) {
    return null;
  }
}

function parseReactArgs(args) {
  const tokens = (Array.isArray(args) ? args : String(args || '').split(/\s+/))
    .map(value => String(value || '').trim())
    .filter(Boolean);
  const linkIndex = tokens.findIndex(token => normalizeChannelPostUrl(token));
  if (linkIndex < 0) return { error: 'Provide a valid WhatsApp channel-post link.' };

  const url = normalizeChannelPostUrl(tokens[linkIndex]);
  const reactionTokens = tokens.filter((_, index) => index !== linkIndex);
  if (!reactionTokens.length) return { error: 'Add one emoji reaction after or before the channel-post link.' };
  if (reactionTokens.length !== 1) return { error: 'Use a single emoji for the reaction.' };
  const reaction = reactionTokens[0];
  if (reaction.length > 32 || /\s/.test(reaction)) {
    return { error: 'Use a single emoji for the reaction.' };
  }
  return { url, reaction };
}

function getApiError(data) {
  const status = String(data?.status || '').toLowerCase();
  if (data?.success === false || data?.status === false || status === 'error' || data?.error) {
    const detail = typeof data?.message === 'string'
      ? data.message
      : typeof data?.error === 'string'
        ? data.error
        : data?.error?.message;
    return String(detail || 'IzzXD rejected the channel reaction request.').slice(0, 220);
  }
  return null;
}

async function updateProgress(socket, from, wait, text, msg) {
  if (wait?.key) {
    try {
      await socket.sendMessage(from, { text, edit: wait.key }, { quoted: msg });
      return;
    } catch (_) {
      // Fall back to a new response on Baileys-compatible hosts without edit support.
    }
  }
  await socket.sendMessage(from, { text }, { quoted: msg });
}

module.exports = {
  commands: ['react'],
  async run(ctx) {
    const { socket, from, msg, args = [], footer, isOwner, prefix = '.' } = ctx;
    if (!isOwner) {
      await socket.sendMessage(from, {
        text: redDragon('CHANNEL REACTION', ['Only the bot owner can use this API-backed command.'], footer)
      }, { quoted: msg });
      return;
    }

    const parsed = parseReactArgs(args);
    if (parsed.error) {
      await socket.sendMessage(from, {
        text: redDragon('CHANNEL REACTION', [
          `Usage: ${prefix}react <channel-post link> <emoji>`,
          `Example: ${prefix}react https://whatsapp.com/channel/<channel>/<post> ❤️`,
          parsed.error
        ], footer)
      }, { quoted: msg });
      return;
    }

    const apiKey = String(process.env.IZZXD_API_KEY || '').trim();
    if (!apiKey) {
      await socket.sendMessage(from, {
        text: redDragon('CHANNEL REACTION', [
          'The IzzXD API key is not configured.',
          'Add IZZXD_API_KEY to the bot host environment, then restart the bot.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    let wait;
    try {
      wait = await socket.sendMessage(from, {
        text: redDragon('CHANNEL REACTION', [`Sending ${parsed.reaction} to the channel post…`], footer)
      }, { quoted: msg });

      const { data } = await axios.get(REACT_ENDPOINT, {
        params: { url: parsed.url, reaction: parsed.reaction },
        headers: { 'X-API-Key': apiKey },
        timeout: REQUEST_TIMEOUT_MS
      });
      const apiError = getApiError(data);
      if (apiError) throw new Error(apiError);

      const confirmation = typeof data?.message === 'string' && data.message.trim()
        ? data.message.trim().slice(0, 180)
        : `Reaction ${parsed.reaction} sent to the WhatsApp channel post.`;
      await updateProgress(socket, from, wait,
        redDragon('CHANNEL REACTION SENT', [confirmation], footer), msg);
    } catch (error) {
      console.error('[REACT] IzzXD channel reaction failed:', error.message);
      let detail = 'IzzXD could not send the reaction. Check the channel-post link and try again.';
      if (error.response?.status === 401 || error.response?.status === 403) {
        detail = 'IzzXD rejected the API key. Verify IZZXD_API_KEY in the bot host environment.';
      } else if (error.response?.status === 429) {
        detail = 'IzzXD rate limit or API quota reached. Try again later or check your IzzXD account.';
      } else if (error.code === 'ECONNABORTED') {
        detail = 'IzzXD did not respond in time. Please try again.';
      } else if (!error.response && error.message && !/timeout|network|socket/i.test(error.message)) {
        detail = error.message.slice(0, 220);
      }
      await updateProgress(socket, from, wait,
        redDragon('CHANNEL REACTION FAILED', [detail], footer), msg).catch(() => {});
    }
  },
  normalizeChannelPostUrl,
  parseReactArgs,
  getApiError
};
