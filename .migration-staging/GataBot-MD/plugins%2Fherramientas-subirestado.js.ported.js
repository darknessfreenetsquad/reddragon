'use strict';

const { redDragon } = require('../lib/response-style');
const viewOnce = require('./view-once');

const MAX_STATUS_TEXT_LENGTH = 700;

module.exports = {
  commands: ['subirestado'],

  async run(ctx) {
    const { socket, from, msg, args, footer, isOwner } = ctx;
    const reply = async (title, lines) => socket.sendMessage(from, {
      text: redDragon(title, lines, footer)
    }, { quoted: msg });

    // Publishing content as the bot is owner-only to prevent unauthorized public posts.
    if (!isOwner) {
      await reply('STATUS PUBLISHING', ['Only the bot owner can publish a WhatsApp Status.']);
      return;
    }

    const caption = Array.isArray(args) ? args.join(' ').trim() : '';
    if (caption.length > MAX_STATUS_TEXT_LENGTH) {
      await reply('STATUS PUBLISHING', [`Status text must be ${MAX_STATUS_TEXT_LENGTH} characters or fewer.`]);
      return;
    }

    try {
      let statusContent;
      const sources = viewOnce.getQuotedSource(msg, socket);

      if (sources?.length) {
        let downloaded = null;
        let lastError = null;
        for (const source of sources) {
          try {
            downloaded = await viewOnce.downloadSource(socket, source);
            if (downloaded) break;
          } catch (error) {
            lastError = error;
          }
        }

        if (!downloaded) {
          if (lastError) throw lastError;
          if (!caption) {
            await reply('STATUS PUBLISHING', ['The quoted message does not contain supported image or video media.']);
            return;
          }
        } else {
          // Do not republish view-once media, which is intended to remain private.
          if (downloaded.isViewOnce) {
            await reply('STATUS PUBLISHING', ['View-once media cannot be published as a Status.']);
            return;
          }

          const mediaCaption = caption || downloaded.payload.caption || '';
          if (downloaded.kind === 'imageMessage') {
            statusContent = {
              image: downloaded.buffer,
              mimetype: downloaded.payload.mimetype || 'image/jpeg',
              caption: mediaCaption
            };
          } else if (downloaded.kind === 'videoMessage') {
            statusContent = {
              video: downloaded.buffer,
              mimetype: downloaded.payload.mimetype || 'video/mp4',
              caption: mediaCaption
            };
          } else {
            await reply('STATUS PUBLISHING', ['Only quoted images and videos can be published as media Statuses.']);
            return;
          }
        }
      }

      if (!statusContent) {
        if (!caption) {
          await reply('STATUS PUBLISHING', [
            'Provide text or reply to an image or video.',
            'Usage: .subirestado <text> or reply to media with .subirestado [caption]'
          ]);
          return;
        }
        statusContent = { text: caption };
      }

      await socket.sendMessage('status@broadcast', statusContent);
      await reply('STATUS PUBLISHED', [
        'Your Status was published successfully.',
        'Visibility depends on the bot account’s WhatsApp privacy and contact settings.'
      ]);
    } catch (error) {
      console.error('[STATUS PUBLISH] Could not publish Status:', error);
      await reply('STATUS PUBLISH ERROR', [error.message || 'WhatsApp could not publish this Status.']);
    }
  }
};
