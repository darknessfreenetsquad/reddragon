'use strict';

const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['tagall', 'everyone'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    if (!ctx.isGroup) {
      await socket.sendMessage(from, { text: redDragon('TAG ALL', ['This command only works in groups.'], footer) }, { quoted: msg });
      return;
    }
    if (!ctx.isOwner && !ctx.isGroupAdmin) {
      await socket.sendMessage(from, { text: redDragon('TAG ALL', ['Only group admins or the bot owner can use this command.'], footer) }, { quoted: msg });
      return;
    }
    let metadata = ctx.groupMetadata;
    if (!metadata?.participants) {
      try { metadata = await socket.groupMetadata(from); }
      catch (error) {
        await socket.sendMessage(from, { text: redDragon('TAG ALL', ['Could not load the group member list. Try again.'], footer) }, { quoted: msg });
        return;
      }
    }
    const participants = [...new Set((metadata.participants || [])
      .map(member => member.id || member.jid)
      .filter(jid => typeof jid === 'string' && jid.includes('@') && !jid.endsWith('@g.us')))];
    if (!participants.length) {
      await socket.sendMessage(from, { text: redDragon('TAG ALL', ['No group members were found.'], footer) }, { quoted: msg });
      return;
    }
    const lines = participants.map(jid => '• @' + jid.split('@')[0]);
    const note = ctx.args?.join(' ').trim();
    await socket.sendMessage(from, {
      text: redDragon('GROUP ANNOUNCEMENT', [note || 'Attention everyone!', '', ...lines], footer),
      mentions: participants
    }, { quoted: msg });
  }
};
