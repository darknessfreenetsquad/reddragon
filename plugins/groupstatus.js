'use strict';

const {
  prepareWAMessageMedia,
  generateWAMessageFromContent,
  proto,
  downloadMediaMessage,
  normalizeMessageContent
} = require('@whiskeysockets/baileys');
const { redDragon } = require('../lib/response-style');

const COLORS = {
  green: 0xFF25D366,
  red: 0xFFFF0000,
  blue: 0xFF0000FF,
  yellow: 0xFFFFFF00,
  purple: 0xFF800080,
  black: 0xFF000000,
  white: 0xFFFFFFFF,
  orange: 0xFFFFA500
};

const MEDIA_TYPES = ['imageMessage', 'videoMessage', 'audioMessage'];

function unwrapMessage(message) {
  let current = normalizeMessageContent(message) || message || {};
  for (let i = 0; i < 8 && current; i += 1) {
    const nested = current.ephemeralMessage?.message ||
      current.viewOnceMessage?.message ||
      current.viewOnceMessageV2?.message ||
      current.viewOnceMessageV2Extension?.message ||
      current.documentWithCaptionMessage?.message ||
      current.editedMessage?.message;
    if (!nested) break;
    current = normalizeMessageContent(nested) || nested;
  }
  return current || {};
}

function getQuotedMedia(msg) {
  const current = unwrapMessage(msg?.message);
  const context = current.extendedTextMessage?.contextInfo ||
    current.imageMessage?.contextInfo ||
    current.videoMessage?.contextInfo ||
    current.audioMessage?.contextInfo;
  if (!context?.quotedMessage) return null;

  const quoted = unwrapMessage(context.quotedMessage);
  const mediaType = MEDIA_TYPES.find(type => quoted[type]);
  if (!mediaType || !context.stanzaId) return null;

  return {
    context,
    quoted,
    mediaType,
    wrapper: {
      key: {
        remoteJid: msg.key?.remoteJid || msg.key?.participant || '',
        id: context.stanzaId,
        ...(context.participant ? { participant: context.participant } : {})
      },
      message: context.quotedMessage
    }
  };
}

function parseText(value) {
  const parts = String(value || '').split(',').map(part => part.trim());
  return {
    text: parts[0] || '',
    color: COLORS[String(parts[1] || 'green').toLowerCase()] || COLORS.green
  };
}

module.exports = {
  commands: ['groupstatus', 'gstatus'],
  async run(ctx) {
    const { socket, from, msg, args = [], footer, isOwner } = ctx;
    const sendReply = lines => socket.sendMessage(from, {
      text: redDragon('GROUP STATUS', lines, footer)
    }, { quoted: msg });

    if (!isOwner) return sendReply(['Owner-only command.']);

    const inGroup = String(from || '').endsWith('@g.us');
    const rawArgs = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
    const quotedMedia = getQuotedMedia(msg);
    let groupId = inGroup ? from : '';
    let statusText = rawArgs;
    let color = COLORS.green;

    if (!inGroup) {
      if (quotedMedia) {
        const match = rawArgs.match(/^(\S+@g\.us)(?:\s+([\s\S]*))?$/);
        if (!match) {
          return sendReply([
            'Reply to an image, video or audio, then use:',
            '.gstatus <group-jid> [caption]'
          ]);
        }
        groupId = match[1];
        statusText = match[2] || '';
      } else {
        const match = rawArgs.match(/^(\d+-\d+@g\.us)\s*,\s*([\s\S]+)$/);
        if (!match) {
          return sendReply([
            'Usage inside a group: .groupstatus Your status text',
            'Reply to media inside a group: .groupstatus [optional caption]',
            'From DM: .gstatus groupjid,text',
            'For media from DM: reply to media with .gstatus groupjid [caption]'
          ]);
        }
        groupId = match[1];
        const parsed = parseText(match[2]);
        statusText = parsed.text;
        color = parsed.color;
      }
    }

    if (!/^\d+-\d+@g\.us$/.test(groupId)) {
      return sendReply(['Could not determine the target group. Use a valid group JID ending in @g.us.']);
    }

    try {
      let innerMessage;

      if (quotedMedia) {
        const { quoted, mediaType, wrapper } = quotedMedia;
        wrapper.key.remoteJid = groupId === from ? from : (msg.key?.remoteJid || from);
        const buffer = await downloadMediaMessage(
          wrapper,
          'buffer',
          {},
          {
            logger: { level: 'silent', child() { return this; }, trace() {}, debug() {}, info() {}, warn() {}, error() {}, fatal() {} },
            reuploadRequest: failed => socket.updateMediaMessage(failed?.message ? failed : wrapper)
          }
        );

        if (!Buffer.isBuffer(buffer) || !buffer.length) throw new Error('WhatsApp returned an empty media file.');

        const source = quoted[mediaType];
        const caption = [source.caption, statusText].filter(Boolean).join('\n').slice(0, 4000);
        let prepared;

        if (mediaType === 'imageMessage') {
          prepared = await prepareWAMessageMedia({ image: buffer, caption }, { upload: socket.waUploadToServer });
          innerMessage = { imageMessage: prepared.imageMessage };
        } else if (mediaType === 'videoMessage') {
          prepared = await prepareWAMessageMedia({ video: buffer, caption }, { upload: socket.waUploadToServer });
          innerMessage = { videoMessage: prepared.videoMessage };
        } else {
          prepared = await prepareWAMessageMedia({
            audio: buffer,
            mimetype: source.mimetype || 'audio/mp4',
            ptt: Boolean(source.ptt)
          }, { upload: socket.waUploadToServer });
          innerMessage = { audioMessage: prepared.audioMessage };
        }
      } else {
        if (!statusText) {
          return sendReply(['Add status text or reply to an image, video or audio message.']);
        }
        innerMessage = {
          extendedTextMessage: {
            text: statusText.slice(0, 4000),
            backgroundArgb: color,
            font: 1
          }
        };
      }

      const generated = generateWAMessageFromContent(
        groupId,
        proto.Message.fromObject({ groupStatusMessageV2: { message: innerMessage } }),
        { userJid: socket.user?.id }
      );

      await socket.relayMessage(groupId, generated.message, { messageId: generated.key.id });

      if (!inGroup) {
        await sendReply([
          'Group status submission sent.',
          'Target: ' + groupId,
          'WhatsApp controls status expiry. Native status updates normally expire after 24 hours.'
        ]);
      }
    } catch (error) {
      console.error('[REDDRAGON GROUP STATUS]', error);
      await sendReply(['Could not send group status: ' + String(error?.message || error).slice(0, 220)]);
    }
  }
};
