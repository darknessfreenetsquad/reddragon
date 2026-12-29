'use strict';

const { createHash } = require('node:crypto');
const { redDragon } = require('../lib/response-style');

function getMessageContextInfo(msg) {
  let content = msg?.message;
  for (let depth = 0; content && depth < 6; depth += 1) {
    const keys = [
      'extendedTextMessage',
      'imageMessage',
      'videoMessage',
      'documentMessage',
      'buttonsResponseMessage',
      'templateButtonReplyMessage',
      'listResponseMessage',
      'interactiveResponseMessage'
    ];
    for (const key of keys) {
      if (content[key]?.contextInfo) return content[key].contextInfo;
    }

    const wrapper = content.ephemeralMessage
      || content.viewOnceMessage
      || content.viewOnceMessageV2
      || content.documentWithCaptionMessage;
    content = wrapper?.message;
  }
  return null;
}

function getParticipantName(groupMetadata, jid, msg) {
  const participant = groupMetadata?.participants?.find(item =>
    item.id === jid || item.jid === jid || item.lid === jid
  );
  if (participant?.name || participant?.notify) return participant.name || participant.notify;
  if (msg?.key?.participant === jid && msg.pushName) return msg.pushName;
  return 'Not available';
}

function getAccountLabel(jid) {
  const [identifier = '', server = ''] = jid.split('@');
  const normalizedIdentifier = identifier.split(':')[0];
  if (server === 's.whatsapp.net') return `+${normalizedIdentifier}`;
  return normalizedIdentifier || 'Not available';
}

module.exports = {
  commands: ['perfil', 'profile'],
  async run(ctx) {
    const { socket, from, msg, prefix = '.', footer, groupMetadata } = ctx;
    const sender = msg?.key?.participant || msg?.key?.remoteJid;
    const mentioned = getMessageContextInfo(msg)?.mentionedJid || [];
    const target = mentioned.find(jid => typeof jid === 'string' && jid.includes('@')) || sender;

    if (!target) {
      await socket.sendMessage(from, {
        text: redDragon('USER PROFILE', [
          'Could not identify the WhatsApp account to display.',
          `Usage: ${prefix}profile [@user]`
        ], footer)
      }, { quoted: msg });
      return;
    }

    const number = getAccountLabel(target);
    const isPhoneJid = target.endsWith('@s.whatsapp.net');
    const serial = createHash('md5').update(target).digest('hex');
    const lines = [
      `Name: ${getParticipantName(groupMetadata, target, msg)}`,
      `${isPhoneJid ? 'Number' : 'Account ID'}: ${number}`,
      ...(isPhoneJid ? [`WhatsApp link: https://wa.me/${number.replace(/\D/g, '')}`] : []),
      `Profile ID: ${serial}`
    ];
    const caption = redDragon('USER PROFILE', lines, footer);

    try {
      if (typeof socket.profilePictureUrl === 'function') {
        const pictureUrl = await socket.profilePictureUrl(target, 'image');
        if (pictureUrl) {
          await socket.sendMessage(from, {
            image: { url: pictureUrl },
            caption,
            mentions: [target]
          }, { quoted: msg });
          return;
        }
      }
    } catch (error) {
      // A missing or private profile picture should not prevent the profile card.
    }

    await socket.sendMessage(from, {
      text: caption,
      mentions: [target]
    }, { quoted: msg });
  }
};
