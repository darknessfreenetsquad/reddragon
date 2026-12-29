'use strict';

const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const { redDragon } = require('../lib/response-style');

const MAX_PARTICIPANTS = 1024;
const MAX_MEDIA_BYTES = 20 * 1024 * 1024;
const MEDIA_TYPES = ['imageMessage', 'videoMessage', 'audioMessage', 'stickerMessage'];

function getContextInfo(msg) {
  const message = msg?.message || {};
  for (const type of [
    'extendedTextMessage',
    'imageMessage',
    'videoMessage',
    'audioMessage',
    'documentMessage'
  ]) {
    if (message[type]?.contextInfo) return message[type].contextInfo;
  }
  return {};
}

function getQuotedMessage(msg) {
  return getContextInfo(msg).quotedMessage || null;
}

function getQuotedMedia(msg) {
  const quoted = getQuotedMessage(msg);
  if (!quoted) return null;
  for (const type of MEDIA_TYPES) {
    if (quoted[type]) return { content: quoted[type], type };
  }
  return null;
}

function getQuotedText(msg) {
  const quoted = getQuotedMessage(msg);
  if (!quoted) return '';
  return quoted.conversation ||
    quoted.extendedTextMessage?.text ||
    quoted.imageMessage?.caption ||
    quoted.videoMessage?.caption ||
    quoted.documentMessage?.caption ||
    '';
}

async function readMedia(media) {
  const mediaType = media.type.replace(/Message$/i, '').toLowerCase();
  const stream = await downloadContentFromMessage(media.content, mediaType);
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > MAX_MEDIA_BYTES) throw new Error('Quoted media exceeds the 20 MB limit.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function uniqueParticipants(metadata) {
  return [...new Set((metadata?.participants || [])
    .map(member => member?.id || member?.jid)
    .filter(jid => typeof jid === 'string' && jid.includes('@') && !jid.endsWith('@g.us')))];
}

module.exports = {
  commands: ['hidetag', 'notificar', 'notify'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    const sendNotice = async lines => socket.sendMessage(from, {
      text: redDragon('GROUP NOTIFICATION', lines, footer)
    }, { quoted: msg });

    if (!ctx.isGroup) {
      await sendNotice(['This command only works in groups.']);
      return;
    }
    if (!ctx.isOwner && !ctx.isGroupAdmin) {
      await sendNotice(['Only group admins or the bot owner can use this command.']);
      return;
    }

    let metadata = ctx.groupMetadata;
    if (!metadata?.participants) {
      try {
        metadata = await socket.groupMetadata(from);
      } catch (error) {
        await sendNotice(['Could not load the group member list. Try again.']);
        return;
      }
    }

    const participants = uniqueParticipants(metadata);
    if (!participants.length) {
      await sendNotice(['No group members were found.']);
      return;
    }
    if (participants.length > MAX_PARTICIPANTS) {
      await sendNotice([`This group exceeds the ${MAX_PARTICIPANTS}-member safety limit; no notification was sent.`]);
      return;
    }

    const note = (Array.isArray(ctx.args) ? ctx.args.join(' ') : String(ctx.args || '')).trim();
    const media = getQuotedMedia(msg);
    const text = note || getQuotedText(msg) || (media ? 'Group notification' : '');
    if (!text) {
      await sendNotice(['Provide notification text or reply to a message or supported media.', 'Usage: .hidetag <message>']);
      return;
    }

    // Mention metadata notifies the group without adding a long invisible-character prefix.
    const contextInfo = { mentionedJid: participants };
    try {
      if (!media) {
        await socket.sendMessage(from, { text, contextInfo }, {});
        return;
      }

      const buffer = await readMedia(media);
      if (media.type === 'imageMessage') {
        await socket.sendMessage(from, { image: buffer, caption: text, contextInfo }, {});
      } else if (media.type === 'videoMessage') {
        await socket.sendMessage(from, { video: buffer, mimetype: 'video/mp4', caption: text, contextInfo }, {});
      } else if (media.type === 'audioMessage') {
        await socket.sendMessage(from, { audio: buffer, mimetype: media.content.mimetype || 'audio/mp4', contextInfo }, {});
      } else {
        await socket.sendMessage(from, { sticker: buffer, contextInfo }, {});
      }
    } catch (error) {
      await sendNotice([`Could not send the group notification: ${error.message}`]);
    }
  }
};
