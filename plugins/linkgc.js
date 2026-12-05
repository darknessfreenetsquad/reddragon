'use strict';

const { redDragon } = require('../lib/response-style');
const { requireGroupAdmin } = require('./group');

module.exports = {
  commands: ['linkgc', 'grouplink', 'gclink'],
  async run(ctx) {
    const { socket, from, msg, footer, isGroup } = ctx;
    if (!isGroup) {
      await socket.sendMessage(from, {
        text: redDragon('GROUP INVITE LINK', ['This command only works inside a WhatsApp group.'], footer)
      }, { quoted: msg });
      return;
    }
    if (!await requireGroupAdmin(ctx, false)) return;

    try {
      const code = await socket.groupInviteCode(from);
      if (!code) throw new Error('WhatsApp did not return an invite code.');
      const link = `https://chat.whatsapp.com/${code}`;
      await socket.sendMessage(from, {
        text: redDragon('GROUP INVITE LINK', [
          link,
          'Share this link only with people you want to invite.'
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[GROUPLINK] Could not get invite code:', error);
      await socket.sendMessage(from, {
        text: redDragon('GROUP LINK ERROR', ['Could not retrieve the invite link. Make sure the bot has permission and try again.'], footer)
      }, { quoted: msg });
    }
  }
};
