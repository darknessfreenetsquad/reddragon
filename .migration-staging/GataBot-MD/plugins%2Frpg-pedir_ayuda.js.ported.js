'use strict';

const { redDragon } = require('../../lib/response-style');

const MAX_PARTICIPANTS = 1024;

module.exports = {
  commands: ['pedirayuda'],
  async run(ctx) {
    const { socket, from, msg, footer, args = [], prefix = '.' } = ctx;

    if (!ctx.isGroup) {
      await socket.sendMessage(from, {
        text: redDragon('REQUESTING HELP', ['This command only works in groups.'], footer)
      }, { quoted: msg });
      return;
    }

    // This sends a group-wide mention, so restrict it to trusted operators.
    if (!ctx.isOwner && !ctx.isGroupAdmin) {
      await socket.sendMessage(from, {
        text: redDragon('REQUESTING HELP', ['Only group admins or the bot owner can use this command.'], footer)
      }, { quoted: msg });
      return;
    }

    let metadata = ctx.groupMetadata;
    if (!metadata?.participants) {
      try {
        metadata = await socket.groupMetadata(from);
      } catch (error) {
        await socket.sendMessage(from, {
          text: redDragon('REQUESTING HELP', ['Could not load the group member list. Try again shortly.'], footer)
        }, { quoted: msg });
        return;
      }
    }

    const participants = [...new Set((metadata.participants || [])
      .map(member => member?.id || member?.jid)
      .filter(jid => typeof jid === 'string' && jid.includes('@') && !jid.endsWith('@g.us')) )];

    if (!participants.length) {
      await socket.sendMessage(from, {
        text: redDragon('REQUESTING HELP', ['No group members were found.'], footer)
      }, { quoted: msg });
      return;
    }

    // WhatsApp groups have a finite member limit; refuse unexpected oversized metadata.
    if (participants.length > MAX_PARTICIPANTS) {
      await socket.sendMessage(from, {
        text: redDragon('REQUESTING HELP', ['The member list is unexpectedly large, so no group-wide mention was sent.'], footer)
      }, { quoted: msg });
      return;
    }

    const request = args.join(' ').trim() || 'Please help!';
    const lines = [
      `Message: ${request}`,
      '',
      ...participants.map(jid => `• @${jid.split('@')[0]}`)
    ];

    await socket.sendMessage(from, {
      text: redDragon('REQUESTING HELP', lines, footer),
      mentions: participants
    }, { quoted: msg });
  }
};
