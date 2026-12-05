'use strict';

const { redDragon } = require('../lib/response-style');

function getContextInfo(message) {
  const content = message?.message || {};
  const wrapped = content.ephemeralMessage?.message ||
    content.viewOnceMessage?.message ||
    content.viewOnceMessageV2?.message ||
    content;
  for (const value of Object.values(wrapped)) {
    if (value && typeof value === 'object' && value.contextInfo) return value.contextInfo;
  }
  return {};
}

module.exports = {
  commands: ['channelid', 'chatid', 'jid'],
  async run(ctx) {
    const { socket, from, msg, footer, isGroup } = ctx;
    const info = getContextInfo(msg);
    const newsletter = info.forwardedNewsletterMessageInfo || {};
    const lines = [
      `Chat ID: ${from || 'Unavailable'}`,
      `Chat type: ${isGroup ? 'Group' : (String(from).endsWith('@newsletter') ? 'WhatsApp Channel' : 'Private chat')}`
    ];

    if (newsletter.newsletterJid) lines.push(`Forwarded channel ID: ${newsletter.newsletterJid}`);
    if (newsletter.newsletterName) lines.push(`Forwarded channel: ${newsletter.newsletterName}`);
    if (info.participant) lines.push(`Quoted sender ID: ${info.participant}`);
    if (msg?.key?.participant) lines.push(`Sender ID: ${msg.key.participant}`);
    if (socket.user?.id) lines.push(`Bot ID: ${socket.user.id}`);

    await socket.sendMessage(from, {
      text: redDragon('CHAT / CHANNEL ID', lines, footer)
    }, { quoted: msg });
  }
};
