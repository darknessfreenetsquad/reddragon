'use strict';

const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['groupinfo', 'group-info'],
  async run(ctx) {
    const { socket, from, msg, footer, isGroup } = ctx;
    if (!isGroup) {
      await socket.sendMessage(from, {
        text: redDragon('GROUP INFO', ['This command only works inside a WhatsApp group.'], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const metadata = ctx.groupMetadata?.participants
        ? ctx.groupMetadata
        : await socket.groupMetadata(from);
      const participants = metadata.participants || [];
      const admins = participants.filter(item => ['admin', 'superadmin'].includes(item.admin));
      const owner = metadata.owner || metadata.subjectOwner || 'Not available';
      const created = metadata.creation
        ? new Date(Number(metadata.creation) * 1000).toLocaleString()
        : 'Not available';
      const description = String(metadata.desc || 'No group description').replace(/\s+/g, ' ').trim();
      const lines = [
        `Name: ${metadata.subject || 'Unknown'}`,
        `Group ID: ${from}`,
        `Members: ${participants.length}`,
        `Admins: ${admins.length}`,
        `Created: ${created}`,
        `Owner: ${owner}`,
        `Description: ${description.slice(0, 500)}`
      ];
      await socket.sendMessage(from, {
        text: redDragon('GROUP INFORMATION', lines, footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[GROUPINFO] Metadata lookup failed:', error);
      await socket.sendMessage(from, {
        text: redDragon('GROUP INFO ERROR', ['WhatsApp could not load this group information. Try again shortly.'], footer)
      }, { quoted: msg });
    }
  }
};
