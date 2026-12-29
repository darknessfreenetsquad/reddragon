'use strict';

const { redDragon } = require('../lib/response-style');
const { requireGroupAdmin } = require('./group');

module.exports = {
  commands: ['nuevolink', 'nuevoenlace', 'revoke', 'resetlink'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;

    // Refresh group permissions before changing the invite link. The helper
    // allows a verified bot owner or group admin and requires the bot to be admin.
    if (!await requireGroupAdmin(ctx, true)) return;

    try {
      if (typeof socket.groupRevokeInvite !== 'function') {
        throw new Error('This Baileys connection does not support group invite-link reset.');
      }

      const inviteCode = await socket.groupRevokeInvite(from);
      if (typeof inviteCode !== 'string' || !inviteCode.trim()) {
        throw new Error('WhatsApp did not return a new invite code.');
      }

      await socket.sendMessage(from, {
        text: redDragon('GROUP INVITE LINK RESET', [
          'The previous invite link has been revoked.',
          `New invite link: https://chat.whatsapp.com/${inviteCode}`
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[GROUP LINK RESET] Could not revoke invite link:', error);
      await socket.sendMessage(from, {
        text: redDragon('GROUP LINK RESET ERROR', [
          'Could not reset the group invite link. Make sure the bot is a group admin and try again.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
