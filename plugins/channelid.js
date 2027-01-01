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

function parseGroupInvite(value) {
  const input = String(value || '').trim();
  if (!input) return null;

  // Accept a full WhatsApp invite URL or just its invite code.
  const match = input.match(/(?:https?:\/\/)?(?:chat\.)?whatsapp\.com\/([A-Za-z0-9_-]+)/i);
  const code = match?.[1] || (/^[A-Za-z0-9_-]{15,}$/.test(input) ? input : '');
  return code || null;
}

module.exports = {
  commands: ['channelid', 'chatid', 'jid'],
  async run(ctx) {
    const { socket, from, msg, footer, isGroup, args = [] } = ctx;
    const rawArgs = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
    const inviteCode = parseGroupInvite(rawArgs);

    if (rawArgs) {
      if (!inviteCode) {
        return socket.sendMessage(from, {
          text: redDragon('GROUP JID LOOKUP', [
            'That does not look like a WhatsApp group invite link.',
            'Usage: .jid https://chat.whatsapp.com/INVITECODE'
          ], footer)
        }, { quoted: msg });
      }

      if (typeof socket.groupGetInviteInfo !== 'function') {
        return socket.sendMessage(from, {
          text: redDragon('GROUP JID LOOKUP', [
            'This Baileys connection does not expose groupGetInviteInfo.',
            'Update the bot WhatsApp library before using invite-link lookup.'
          ], footer)
        }, { quoted: msg });
      }

      try {
        const info = await socket.groupGetInviteInfo(inviteCode);
        const groupJid = info?.id || info?.jid || '';
        if (!/^\d+-\d+@g\.us$/.test(groupJid)) {
          throw new Error('WhatsApp did not return a valid group JID.');
        }

        const lines = [
          'Group name: ' + (info.subject || 'Unavailable'),
          'Group JID: ' + groupJid,
          'Invite code resolved successfully.'
        ];
        return socket.sendMessage(from, {
          text: redDragon('GROUP JID', lines, footer)
        }, { quoted: msg });
      } catch (error) {
        const message = String(error?.message || error);
        return socket.sendMessage(from, {
          text: redDragon('GROUP JID LOOKUP FAILED', [
            message.includes('not-authorized') || message.includes('401')
              ? 'The invite may be invalid, revoked, or inaccessible.'
              : message.slice(0, 220)
          ], footer)
        }, { quoted: msg });
      }
    }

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
    lines.push('Tip: .jid <WhatsApp group invite link> returns that group JID.');

    await socket.sendMessage(from, {
      text: redDragon('CHAT / CHANNEL ID', lines, footer)
    }, { quoted: msg });
  }
};
