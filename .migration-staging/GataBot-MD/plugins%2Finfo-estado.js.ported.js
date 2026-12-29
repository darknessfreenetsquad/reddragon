// Original feature and credits: GataBot-MD — Gata Dios. The source asks that
// these credits remain intact; attribution is preserved in this adaptation.
'use strict';

const { redDragon } = require('../lib/response-style');

function formatUptime(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainingSeconds = total % 60;
  return [hours, minutes, remainingSeconds]
    .map(value => String(value).padStart(2, '0'))
    .join(':');
}

module.exports = {
  commands: ['estado', 'status', 'estate', 'state', 'heygata', 'stado', 'stats', 'botstat', 'botstatus'],
  async run(ctx) {
    const { socket, from, msg, footer, isGroup, groupMetadata } = ctx;
    const uptime = formatUptime(process.uptime());
    const participantCount = Array.isArray(groupMetadata?.participants)
      ? groupMetadata.participants.length
      : null;
    const lines = [
      `Hello, ${msg?.pushName || 'there'}.`,
      `Bot status: Active`,
      `Uptime: ${uptime}`,
      `Chat type: ${isGroup ? 'Group' : 'Private'}`
    ];

    if (participantCount !== null) lines.push(`Group members: ${participantCount}`);

    const status = redDragon('BOT STATUS', lines, footer);
    await socket.sendMessage(from, { text: status }, { quoted: msg });
  }
};
