'use strict';

const { redDragon } = require('../../lib/response-style');

const MAX_DISPLAYED = 100;

module.exports = {
  commands: [
    'bloqueados',
    'bloqueadoslista',
    'listablock',
    'blocklist',
    'listblock',
    'listabloqueados'
  ],

  async run(ctx) {
    const { socket, from, msg, isOwner } = ctx;

    // The bot-wide blocklist contains user identifiers, so only the owner may view it.
    if (!isOwner) {
      return socket.sendMessage(from, {
        text: redDragon('Owner only', ['Only the bot owner can view the blocked-user list.'])
      }, { quoted: msg });
    }

    try {
      const fetched = await socket.fetchBlocklist();
      const blocked = Array.isArray(fetched) ? fetched : [];
      const visible = blocked.slice(0, MAX_DISPLAYED);
      const mentions = visible.filter((jid) => typeof jid === 'string' && jid.includes('@'));
      const lines = [`Total blocked: ${blocked.length}`, ''];

      if (visible.length === 0) {
        lines.push('No users are currently blocked.');
      } else {
        for (const jid of visible) {
          const number = String(jid).split('@')[0];
          lines.push(`🚫 @${number}`);
        }
      }

      if (blocked.length > visible.length) {
        lines.push('', `Showing the first ${visible.length} entries to keep this message within a manageable size.`);
      }

      lines.push('', 'Please do not call the bot to avoid being blocked.');

      return socket.sendMessage(from, {
        text: redDragon('Blocked users', lines),
        mentions
      }, { quoted: msg });
    } catch (error) {
      return socket.sendMessage(from, {
        text: redDragon('Could not retrieve the blocklist', [
          'The WhatsApp connection did not return the blocked-user list. Please try again later.'
        ])
      }, { quoted: msg });
    }
  }
};
