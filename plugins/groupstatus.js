'use strict';

const {
  prepareWAMessageMedia,
  generateWAMessageFromContent,
  proto,
  downloadMediaMessage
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

function normalizeJid(jid) {
  return String(jid || '').split(':')[0];
}

function unwrapMessage(message) {
  let current = message;
  for (let i = 0; i < 6 && current; i++) {
    const key = Object.keys(current).find(name =>
      ['ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension', 'documentWithCaptionMessage'].includes(name)
    );
    if (!key) break;
    current = current[key]?.message;
  }
  return current || {};
}

module.exports = {
  commands: ['groupstatus', 'gstatus'],
  async run(ctx) {
    const { socket, from, msg, args = [], footer, isOwner } = ctx;
    if (!isOwner) {
      await socket.sendMessage(from, {
        text: redDragon('GROUP STATUS', ['Owner-only command.'], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const quoted = ctx.quoted || msg?.quoted || null;
      const inGroup = String(from || '').endsWith('@g.us');
      let groupId = inGroup ? from : '';
      let messageText = '';
      let color = COLORS.green;

      if (!inGroup) {
        const raw = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
        const commaParts = raw.split(',').map(part => part.trim());
        if (quoted) {
          groupId = args[0] || '';
        } else {
          if (commaParts.length < 2) {
            await socket.sendMessage(from, {
              text: redDragon('GROUP STATUS', [
                'Usage in DM: .gstatus groupjid,text,color',
                'Example: .gstatus 12345-678@g.us,Hello group!,blue',
                'Or quote image/video/audio and use: .gstatus groupjid'
              ], footer)
            }, { quoted: msg });
            return;
          }
          groupId = commaParts[0];
          messageText = commaParts[1];
          const colorName = String(commaParts[2] || 'green').toLowerCase();
          if (COLORS[colorName]) color = COLORS[colorName];
        }
      } else {
        messageText = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
      }

      if (!/^[0-9]+-[0-9]+@g\.us$/.test(groupId)) {
        await socket.sendMessage(from, {
          text: redDragon('GROUP STATUS', ['Please provide a valid group JID ending in @g.us.'], footer)
        }, { quoted: msg });
        return;
      }

      let innerMessage;
      if (quoted) {
        const source = unwrapMessage(quoted.message || quoted.msg || {});
        const mediaKind = ['imageMessage', 'videoMessage', 'audioMessage'].find(kind => source[kind]);
        if (!mediaKind) {
          await socket.sendMessage(from, {
            text: redDragon('GROUP STATUS', ['Quote an image, video, or audio message.'], footer)
          }, { quoted: msg });
          return;
        }
        const buffer = await downloadMediaMessage(
          { key: quoted.key || msg?.quoted?.key, message: quoted.message || quoted.msg },
          'buffer',
          {},
          { logger: console, reuploadRequest: socket.updateMediaMessage }
        );
        if (!buffer?.length) throw new Error('Quoted media download returned an empty file.');

        let mediaPayload;
        if (mediaKind === 'imageMessage') {
          mediaPayload = await prepareWAMessageMedia({
            image: buffer,
            caption: source.imageMessage.caption || ''
          }, { upload: socket.waUploadToServer });
          innerMessage = { imageMessage: mediaPayload.imageMessage };
        } else if (mediaKind === 'videoMessage') {
          mediaPayload = await prepareWAMessageMedia({
            video: buffer,
            caption: source.videoMessage.caption || ''
          }, { upload: socket.waUploadToServer });
          innerMessage = { videoMessage: mediaPayload.videoMessage };
        } else {
          mediaPayload = await prepareWAMessageMedia({
            audio: buffer,
            mimetype: source.audioMessage.mimetype || 'audio/mp4',
            ptt: Boolean(source.audioMessage.ptt)
          }, { upload: socket.waUploadToServer });
          innerMessage = { audioMessage: mediaPayload.audioMessage };
        }
      } else {
        if (!messageText) {
          await socket.sendMessage(from, {
            text: redDragon('GROUP STATUS', ['Provide status text or quote image/video/audio media.'], footer)
          }, { quoted: msg });
          return;
        }
        innerMessage = {
          extendedTextMessage: {
            text: messageText,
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
        await socket.sendMessage(from, {
          text: redDragon('GROUP STATUS', ['Group status sent successfully.'], footer)
        }, { quoted: msg });
      }
    } catch (error) {
      console.error('[GROUP STATUS] Failed:', error);
      await socket.sendMessage(from, {
        text: redDragon('GROUP STATUS', ['Could not send group status: ' + (error.message || 'unknown error')], footer)
      }, { quoted: msg }).catch(() => {});
    }
  }
};
