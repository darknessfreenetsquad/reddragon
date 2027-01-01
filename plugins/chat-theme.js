'use strict';

/*
 * RedDragon shared group wallpaper placeholder.
 *
 * The experimental private WhatsApp chat-theme protocol patch is intentionally
 * disabled until a verified image-wallpaper implementation is supplied.
 * This keeps normal bot image themes independent from group wallpaper support.
 */

const { redDragon } = require('../lib/theme');

async function reply(ctx, lines) {
  await ctx.socket.sendMessage(ctx.from, {
    text: redDragon('GROUP WALLPAPER', lines, ctx.footer)
  }, { quoted: ctx.msg });
}

module.exports = {
  commands: ['theme'],
  async run(ctx) {
    const mode = String(ctx.args?.[0] || '').toLowerCase();

    if (!ctx.isGroup || !String(ctx.from || '').endsWith('@g.us')) {
      await reply(ctx, [
        'This command is for WhatsApp groups.',
        'Bot artwork themes are managed separately with .imagetheme.'
      ]);
      return;
    }

    if (!ctx.isOwner) {
      await reply(ctx, ['Only the RedDragon owner can manage shared group wallpapers.']);
      return;
    }

    await reply(ctx, [
      'Shared image wallpapers are temporarily paused while we wait for the verified wallpaper protocol.',
      'No group setting was changed.',
      'Your current bot image theme remains active.',
      'Use .imagetheme to change Gojo, Itachi, or another bot artwork theme.',
      mode === 'on' || mode === 'off' || mode === 'on' && String(ctx.args?.[1] || '').toLowerCase() === 'bot'
        ? 'Requested mode: ' + (mode === 'on' ? 'ON' : 'OFF') + '. It has not been applied.'
        : 'Shared wallpaper changes are not currently enabled.'
    ]);
  }
};
