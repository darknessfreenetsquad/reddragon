'use strict';

const { redDragon } = require('../lib/response-style');

const MAX_GROUPS_TO_DISPLAY = 30;

function identityKeys(values) {
  const keys = new Set();
  for (const value of values.filter(Boolean)) {
    const raw = String(value).trim();
    if (!raw) continue;
    keys.add(raw.toLowerCase().split(':')[0]);
    const number = raw.split('@')[0].split(':')[0].replace(/\D/g, '');
    if (number) keys.add(number);
  }
  return keys;
}

function participantIsBotAdmin(participants, botKeys) {
  return (participants || []).some(participant => {
    const participantKeys = identityKeys([
      participant?.id,
      participant?.jid,
      participant?.lid,
      participant?.phoneNumber
    ]);
    const isBot = [...participantKeys].some(key => botKeys.has(key));
    return isBot && ['admin', 'superadmin'].includes(participant?.admin);
  });
}

function cleanGroupName(value) {
  return String(value || 'Unnamed group').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}

module.exports = {
  commands: [
    'groups',
    'grouplist',
    'listadegrupo',
    'gruposlista',
    'listagrupos',
    'listadegrupos',
    'grupolista',
    'listagrupo'
  ],

  async run(ctx) {
    const { socket, from, msg, footer } = ctx;

    // The directory contains private group IDs and invitation links; never expose it to regular users.
    if (ctx.isOwner !== true) {
      await socket.sendMessage(from, {
        text: redDragon('GROUP DIRECTORY', ['This private group inventory is available to the bot owner only.'], footer)
      }, { quoted: msg });
      return;
    }

    if (typeof socket.groupFetchAllParticipating !== 'function') {
      await socket.sendMessage(from, {
        text: redDragon('GROUP DIRECTORY', ['This Baileys connection does not support fetching the participating group list.'], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const fetchedGroups = await socket.groupFetchAllParticipating();
      const groups = Object.entries(fetchedGroups || {})
        .filter(([jid, metadata]) => (metadata?.id || jid)?.endsWith('@g.us'))
        .map(([jid, metadata]) => ({ jid: metadata?.id || jid, metadata: metadata || {} }))
        .sort((left, right) => cleanGroupName(left.metadata.subject).localeCompare(cleanGroupName(right.metadata.subject)));
      const botKeys = identityKeys([socket.user?.id, socket.user?.lid, socket.user?.phoneNumber]);
      const shownGroups = groups.slice(0, MAX_GROUPS_TO_DISPLAY);
      const lines = [`Participating groups found: ${groups.length}`, ''];

      for (let index = 0; index < shownGroups.length; index++) {
        const { jid, metadata } = shownGroups[index];
        const participants = Array.isArray(metadata.participants) ? metadata.participants : [];
        const botIsAdmin = participantIsBotAdmin(participants, botKeys);
        let inviteLink = 'Unavailable: the bot is not a group admin.';

        // Only fetch an invite code where WhatsApp metadata confirms bot admin status.
        if (botIsAdmin && typeof socket.groupInviteCode === 'function') {
          try {
            const code = await socket.groupInviteCode(jid);
            inviteLink = code ? `https://chat.whatsapp.com/${code}` : 'Unavailable: WhatsApp returned no invite code.';
          } catch (error) {
            inviteLink = 'Unavailable: WhatsApp could not return an invite code.';
          }
        }

        lines.push(
          `${index + 1}. ${cleanGroupName(metadata.subject)}`,
          `   Group ID: ${jid}`,
          '   Bot is a member: Yes',
          `   Bot is an admin: ${botIsAdmin ? 'Yes' : 'No'}`,
          `   Members: ${participants.length}`,
          `   Invite: ${inviteLink}`,
          ''
        );
      }

      if (groups.length > shownGroups.length) {
        lines.push(`Showing ${shownGroups.length} of ${groups.length} groups to keep this response bounded.`);
      }
      if (!groups.length) lines.push('No participating groups were returned by WhatsApp.');

      await socket.sendMessage(from, {
        text: redDragon('GROUP DIRECTORY', lines, footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[GROUP DIRECTORY] Could not fetch participating groups:', error);
      await socket.sendMessage(from, {
        text: redDragon('GROUP DIRECTORY ERROR', ['WhatsApp could not load the participating group list. Try again shortly.'], footer)
      }, { quoted: msg });
    }
  }
};
