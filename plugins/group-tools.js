'use strict';

const { redDragon } = require('../lib/response-style');

function jidOf(member) {
  return member?.id || member?.jid || member?.phoneNumber || null;
}

async function metadataFor(ctx) {
  if (!ctx.isGroup) {
    await ctx.socket.sendMessage(ctx.from, {
      text: redDragon('GROUP COMMAND', ['This command only works inside a WhatsApp group.'], ctx.footer)
    }, { quoted: ctx.msg });
    return null;
  }
  try {
    const metadata = ctx.groupMetadata?.participants
      ? ctx.groupMetadata
      : await ctx.socket.groupMetadata(ctx.from);
    return metadata;
  } catch (error) {
    console.error('[GROUP TOOLS] Metadata lookup failed:', error.message);
    await ctx.socket.sendMessage(ctx.from, {
      text: redDragon('GROUP COMMAND', ['Could not load the group member list. Try again shortly.'], ctx.footer)
    }, { quoted: ctx.msg });
    return null;
  }
}

function uniqueJids(members) {
  return [...new Set(members.map(jidOf).filter(jid =>
    typeof jid === 'string' && jid.includes('@') && !jid.endsWith('@g.us')
  ))];
}

module.exports = {
  commands: ['tagadmins', 'hidetag', 'staff'],
  async run(ctx) {
    const { socket, from, msg, command, args = [], footer } = ctx;
    if (!ctx.isOwner && !ctx.isGroupAdmin) {
      await socket.sendMessage(from, {
        text: redDragon('GROUP COMMAND', ['Only group admins or the bot owner can use this command.'], footer)
      }, { quoted: msg });
      return;
    }

    const metadata = await metadataFor(ctx);
    if (!metadata) return;
    const members = metadata.participants || [];
    const admins = members.filter(member => ['admin', 'superadmin'].includes(member.admin));
    const adminJids = uniqueJids(admins);

    if (command === 'tagadmins') {
      if (!adminJids.length) {
        await socket.sendMessage(from, { text: redDragon('TAG ADMINS', ['No group admins were found.'], footer) }, { quoted: msg });
        return;
      }
      await socket.sendMessage(from, {
        text: redDragon('GROUP ADMINS', ['Attention, group admins!', '', ...adminJids.map(jid => '• @' + jid.split('@')[0])], footer),
        mentions: adminJids
      }, { quoted: msg });
      return;
    }

    if (command === 'hidetag') {
      const participants = uniqueJids(members);
      if (!participants.length) {
        await socket.sendMessage(from, { text: redDragon('HIDETAG', ['No group members were found.'], footer) }, { quoted: msg });
        return;
      }
      const note = args.join(' ').trim() || 'Attention everyone!';
      // Mention metadata not shown as visible @names, while still notifying participants.
      await socket.sendMessage(from, { text: note + '\u2063', mentions: participants }, { quoted: msg });
      return;
    }

    if (command === 'staff') {
      if (!adminJids.length) {
        await socket.sendMessage(from, { text: redDragon('GROUP STAFF', ['No admins or moderators were found.'], footer) }, { quoted: msg });
        return;
      }
      const lines = admins.map(member => {
        const jid = jidOf(member);
        const role = member.admin === 'superadmin' ? 'Group owner' : 'Admin';
        return role + ': @' + jid.split('@')[0];
      });
      await socket.sendMessage(from, {
        text: redDragon('GROUP STAFF', lines, footer),
        mentions: adminJids
      }, { quoted: msg });
    }
  }
};
