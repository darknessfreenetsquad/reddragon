'use strict';

const { redDragon } = require('../lib/response-style');

function senderJid(msg) {
  const key = msg?.key || {};
  const jid = key.participant || key.participantAlt || key.remoteJid;
  return typeof jid === 'string' && jid.includes('@') && !jid.endsWith('@g.us') ? jid : null;
}

module.exports = {
  commands: ['newgc'],
  async run(ctx) {
    const { socket, from, msg, args, footer, isOwner } = ctx;

    if (!isOwner) {
      await socket.sendMessage(from, {
        text: redDragon('CREATE GROUP', ['Only the bot owner can use this command.'], footer)
      }, { quoted: msg });
      return;
    }

    const name = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
    if (!name) {
      await socket.sendMessage(from, {
        text: redDragon('CREATE GROUP', ['Provide a group name.', 'Usage: .newgc <group name>'], footer)
      }, { quoted: msg });
      return;
    }
    if (name.length > 25) {
      await socket.sendMessage(from, {
        text: redDragon('CREATE GROUP', ['Group names must be 25 characters or fewer.'], footer)
      }, { quoted: msg });
      return;
    }

    const ownerJid = senderJid(msg);
    if (!ownerJid) {
      await socket.sendMessage(from, {
        text: redDragon('CREATE GROUP', ['Unable to identify your WhatsApp account, so no group was created.'], footer)
      }, { quoted: msg });
      return;
    }

    await socket.sendMessage(from, {
      text: redDragon('CREATE GROUP', [`Creating “${name}”…`], footer)
    }, { quoted: msg });

    let createdGroup = null;
    try {
      createdGroup = await socket.groupCreate(name, [ownerJid]);
      const groupId = createdGroup?.id || createdGroup?.gid;
      if (!groupId) throw new Error('WhatsApp did not return the new group ID.');

      const inviteCode = await socket.groupInviteCode(groupId);
      if (!inviteCode) throw new Error('WhatsApp did not return a group invite code.');
      const inviteUrl = `https://chat.whatsapp.com/${inviteCode}`;

      // Keep invite links out of group chats: send the link only to the invoking owner.
      await socket.sendMessage(ownerJid, {
        text: redDragon('GROUP CREATED', [`Name: ${name}`, `Invite link: ${inviteUrl}`], footer)
      });

      await socket.sendMessage(from, {
        text: redDragon('GROUP CREATED', ['The group was created and its invite link was sent privately to you.'], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('Group creation command failed:', error.message);
      const details = createdGroup
        ? 'The group may already have been created, but the invite link could not be retrieved or delivered. Check your WhatsApp chats before retrying.'
        : 'WhatsApp could not create the group. Try again later.';
      await socket.sendMessage(from, {
        text: redDragon('GROUP CREATION ERROR', [details], footer)
      }, { quoted: msg });
    }
  }
};
