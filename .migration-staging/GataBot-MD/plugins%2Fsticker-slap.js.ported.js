'use strict';

const { sticker } = require('../lib/sticker');
const { redDragon } = require('../lib/response-style');

// Fixed source asset URLs only; no user-supplied URL is fetched.
const SLAP_GIFS = [
  'https://media.tenor.com/XiYuU9h44-AAAAAC/anime-slap-mad.gif',
  'https://img.photobucket.com/albums/v639/aoie_emesai/100handslap.gif',
  'https://gifdb.com/images/high/yuruyuri-akari-kyoko-anime-slap-fcacgc0edqhci6eh.gif',
  'https://gifdb.com/images/file/anime-sibling-slap-ptjipasdw3i3hsb0.gif',
  'https://c.tenor.com/Lc7C5mLIVIQAAAAC/tenor.gif',
  'https://i.pinimg.com/originals/71/a5/1c/71a51cd5b7a3e372522b5011bdf40102.gif'
];

function getContextInfo(msg) {
  let content = msg?.message;
  for (let depth = 0; content && depth < 4; depth += 1) {
    const wrapped = content.ephemeralMessage?.message ||
      content.viewOnceMessage?.message ||
      content.viewOnceMessageV2?.message;
    if (!wrapped) break;
    content = wrapped;
  }
  return content?.extendedTextMessage?.contextInfo ||
    content?.imageMessage?.contextInfo ||
    content?.videoMessage?.contextInfo ||
    content?.documentMessage?.contextInfo || {};
}

function jidNumber(jid) {
  return String(jid || '').split('@')[0].split(':')[0];
}

module.exports = {
  commands: ['slap', 'bofetada', 'manotada', 'abofetear', 'golpear'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    const sender = msg?.key?.participant || msg?.key?.remoteJid;
    if (!sender) {
      await socket.sendMessage(from, {
        text: redDragon('SLAP', ['Could not identify the sender.'], footer)
      }, { quoted: msg });
      return;
    }

    const contextInfo = getContextInfo(msg);
    const targets = [
      ...(Array.isArray(contextInfo.mentionedJid) ? contextInfo.mentionedJid : []),
      ...(contextInfo.quotedMessage && contextInfo.participant ? [contextInfo.participant] : [])
    ].filter((jid, index, list) => typeof jid === 'string' && jid.includes('@') && list.indexOf(jid) === index);

    if (!targets.length) targets.push(sender);

    const senderNumber = jidNumber(sender);
    const targetLabels = targets.map((jid) => jid === sender
      ? 'someone'
      : `@${jidNumber(jid)}`);
    const mentions = targets.filter((jid) => jid !== sender);
    const slapSticker = await sticker(
      null,
      SLAP_GIFS[Math.floor(Math.random() * SLAP_GIFS.length)],
      'Red Dragon Slap'
    );

    await socket.sendMessage(from, {
      text: redDragon('SLAP', [`+${senderNumber} slapped ${targetLabels.join(', ')}.`], footer),
      ...(mentions.length ? { mentions } : {})
    }, { quoted: msg });
    await socket.sendMessage(from, { sticker: slapSticker }, { quoted: msg });
  }
};
