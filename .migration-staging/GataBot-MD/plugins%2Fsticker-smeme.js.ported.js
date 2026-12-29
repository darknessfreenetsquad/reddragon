'use strict';

const { readMedia, uploadToUrl } = require('../../plugins/converter');
const { sticker } = require('../../lib/sticker');
const { redDragon } = require('../../lib/response-style');

const MAX_CAPTION_LENGTH = 80;

function response(title, lines, footer) {
  return redDragon(title, lines, footer);
}

module.exports = {
  commands: ['smeme'],

  async run(ctx) {
    const { socket, from, msg, args, prefix, footer } = ctx;
    const input = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
    const [top = '', bottom = ''] = input.split('|', 2).map((part) => part.trim());

    if (top.length > MAX_CAPTION_LENGTH || bottom.length > MAX_CAPTION_LENGTH) {
      await socket.sendMessage(from, {
        text: response('MEME STICKER', [`Keep each caption to ${MAX_CAPTION_LENGTH} characters or fewer.`], footer)
      }, { quoted: msg });
      return;
    }

    let media;
    try {
      media = await readMedia(msg);
    } catch (error) {
      await socket.sendMessage(from, {
        text: response('MEME STICKER', [
          'Reply to an image or send one with this command.',
          `Usage: ${prefix || '.'}smeme TOP TEXT|BOTTOM TEXT`,
          error.message
        ], footer)
      }, { quoted: msg });
      return;
    }

    if (!/^image\/(?:jpe?g|png)$/i.test(media.mime)) {
      await socket.sendMessage(from, {
        text: response('MEME STICKER', ['Only JPEG and PNG images are supported.'], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const imageUrl = await uploadToUrl(media);
      const memeUrl = `https://api.memegen.link/images/custom/${encodeURIComponent(top)}/${encodeURIComponent(bottom)}.png?background=${encodeURIComponent(imageUrl)}`;
      const stickerBuffer = await sticker(null, memeUrl);
      await socket.sendMessage(from, { sticker: stickerBuffer }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, {
        text: response('MEME STICKER ERROR', [error.message || 'The sticker could not be created.'], footer)
      }, { quoted: msg });
    }
  }
};
