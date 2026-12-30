'use strict';

const { redDragon } = require('../lib/response-style');

const seenMessages = new Map();
const GROUP_LINK = /https?:\/\/chat\.whatsapp\.com\/([A-Za-z0-9]{10,64})(?:[/?#][^\s]*)?/i;
const CHANNEL_LINK = /https?:\/\/(?:www\.)?whatsapp\.com\/channel\/([A-Za-z0-9_-]+)(?:[/?#][^\s]*)?/i;

function enabled(value) {
  return value === true || String(value).toLowerCase() === 'true' || String(value).toLowerCase() === 'on';
}

function extractText(message) {
  let current = message;
  for (let i = 0; i < 5 && current; i++) {
    if (current.ephemeralMessage?.message) current = current.ephemeralMessage.message;
    else if (current.viewOnceMessage?.message) current = current.viewOnceMessage.message;
    else if (current.viewOnceMessageV2?.message) current = current.viewOnceMessageV2.message;
    else if (current.documentWithCaptionMessage?.message) current = current.documentWithCaptionMessage.message;
    else break;
  }
  return current?.conversation ||
    current?.extendedTextMessage?.text ||
    current?.imageMessage?.caption ||
    current?.videoMessage?.caption ||
    current?.documentMessage?.caption ||
    current?.documentWithCaptionMessage?.message?.documentMessage?.caption || '';
}

function findInvites(text) {
  const input = String(text || '');
  const matches = [];
  const group = input.match(GROUP_LINK);
  if (group) matches.push({ type: 'group', value: group[0].replace(/[),.!?]+$/, ''), code: group[1] });
  const channel = input.match(CHANNEL_LINK);
  if (channel) matches.push({ type: 'channel', value: channel[0].replace(/[),.!?]+$/, ''), code: channel[1] });
  return matches;
}

async function joinInvite(socket, invite) {
  if (invite.type === 'group') {
    if (typeof socket.groupAcceptInvite !== 'function') throw new Error('Group joining is not supported by this connection.');
    const joined = await socket.groupAcceptInvite(invite.code);
    return `Joined the group${typeof joined === 'string' ? ` (${joined})` : ''}.`;
  }

  if (invite.type === 'channel') {
    if (typeof socket.newsletterMetadata !== 'function' || typeof socket.newsletterFollow !== 'function') {
      throw new Error('Channel following is not supported by this connection.');
    }
    const metadata = await socket.newsletterMetadata('invite', invite.code || invite.value);
    const jid = metadata?.id || metadata?.jid;
    if (typeof jid !== 'string' || !jid.endsWith('@newsletter')) {
      throw new Error('That channel invite did not resolve to a valid channel.');
    }
    await socket.newsletterFollow(jid);
    return `Followed the channel${metadata?.name ? ` “${metadata.name}”` : ''}.`;
  }

  throw new Error('Unsupported invite type.');
}

function render(ctx, lines) {
  return redDragon('WHATSAPP AUTOJOIN', lines, ctx.footer);
}

function remember(messageKey) {
  seenMessages.set(messageKey, Date.now());
  while (seenMessages.size > 500) seenMessages.delete(seenMessages.keys().next().value);
}

function ownerJidFor(socket, msg) {
  if (msg.key?.fromMe && socket.user?.id) return String(socket.user.id).replace(/:\d+(?=@)/, '');
  return msg.key?.participant || msg.key?.remoteJid || '';
}

module.exports = {
  commands: ['autojoin'],

  async run(ctx) {
    const { socket, from, msg, args = [], footer, isOwner, isGroup, getUserConfig, setUserConfig } = ctx;
    if (!isOwner) {
      await socket.sendMessage(from, { text: render(ctx, ['Only the bot owner can configure or use autojoin.']) }, { quoted: msg });
      return;
    }
    if (isGroup) {
      await socket.sendMessage(from, { text: render(ctx, ['Use .autojoin in a private chat to avoid exposing invite links.']) }, { quoted: msg });
      return;
    }

    const config = { ...((await getUserConfig?.()) || {}) };
    const action = String(args[0] || 'show').toLowerCase();
    if (action === 'on' || action === 'off') {
      config.AUTO_JOIN_OWNER_INVITES = action === 'on';
      await setUserConfig?.(config);
      const state = action === 'on'
        ? 'ON. The bot will join group or follow channel invites only when you post those links.'
        : 'OFF. Owner-posted invite links will not be joined automatically.';
      await socket.sendMessage(from, { text: render(ctx, [state, 'Other users’ links are never auto-joined.']) }, { quoted: msg });
      return;
    }

    if (action === 'group' || action === 'channel') {
      const link = args.slice(1).join(' ').trim();
      const invite = findInvites(link).find(item => item.type === action);
      if (!invite) {
        await socket.sendMessage(from, {
          text: render(ctx, [`Usage: .autojoin ${action} <WhatsApp invite link>`])
        }, { quoted: msg });
        return;
      }
      try {
        const result = await joinInvite(socket, invite);
        await socket.sendMessage(from, { text: render(ctx, [result]) }, { quoted: msg });
      } catch (error) {
        await socket.sendMessage(from, { text: render(ctx, [`Could not join/follow: ${String(error.message || 'unknown error').slice(0, 180)}`]) }, { quoted: msg });
      }
      return;
    }

    await socket.sendMessage(from, {
      text: render(ctx, [
        `Owner invite autojoin: ${enabled(config.AUTO_JOIN_OWNER_INVITES) ? 'ON' : 'OFF'}`,
        '.autojoin on|off',
        '.autojoin group <invite link>',
        '.autojoin channel <invite link>',
        'Automatic joining is limited to invite links you send; links from other people are ignored.'
      ])
    }, { quoted: msg });
  },

  async onMessage(socket, msg, userConfig = {}, options = {}) {
    if (!options.isOwner || !enabled(userConfig.AUTO_JOIN_OWNER_INVITES)) return;
    const remoteJid = msg?.key?.remoteJid;
    const id = msg?.key?.id;
    if (!remoteJid || !msg?.message || remoteJid === 'status@broadcast' || !id) return;

    const text = extractText(msg.message);
    const prefix = options.prefix || '.';
    if (new RegExp(`^${String(prefix).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}autojoin\\b`, 'i').test(text.trim())) return;

    const invites = findInvites(text).slice(0, 2);
    if (!invites.length) return;
    const session = String(socket.user?.id || 'session').split(':')[0];
    const messageKey = `${session}:${id}`;
    if (seenMessages.has(messageKey)) return;
    remember(messageKey);

    const results = [];
    for (const invite of invites) {
      try {
        results.push(await joinInvite(socket, invite));
      } catch (error) {
        results.push(`Could not join/follow: ${String(error.message || 'unknown error').slice(0, 180)}`);
      }
    }

    const ownerJid = ownerJidFor(socket, msg);
    if (!ownerJid || ownerJid.endsWith('@g.us')) return;
    try {
      await socket.sendMessage(ownerJid, { text: render({ footer: 'REDDRAGON' }, results) });
    } catch (error) {
      console.warn('[AUTOJOIN] Could not send the private result to the owner:', error.message);
    }
  },

  findInvites,
  joinInvite
};
