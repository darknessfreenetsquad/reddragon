'use strict';

const { redDragon } = require('../lib/response-style');

const MAX_ADMIN_MENTIONS = 20;

function validUserJid(jid) {
  return typeof jid === 'string' && jid.includes('@') && !jid.endsWith('@g.us');
}

function jidLabel(jid) {
  return jid.split('@')[0].split(':')[0];
}

module.exports = {
  // `groupinfo` already belongs to the project's existing group-info plugin.
  // Keep the source aliases that do not collide and provide `groupinfo2` instead.
  commands: ['groupinfo2', 'infogrupo', 'grupinfo', 'infogrup', 'infogroup', 'infogc'],

  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    if (!ctx.isGroup) {
      await socket.sendMessage(from, {
        text: redDragon('GROUP INFORMATION', ['This command only works inside a WhatsApp group.'], footer)
      }, { quoted: msg });
      return;
    }

    let metadata;
    try {
      metadata = ctx.groupMetadata?.participants
        ? ctx.groupMetadata
        : await socket.groupMetadata(from);
    } catch (error) {
      console.error('[GROUPINFO2] Metadata lookup failed:', error);
      await socket.sendMessage(from, {
        text: redDragon('GROUP INFORMATION', ['WhatsApp could not load this group information. Please try again shortly.'], footer)
      }, { quoted: msg });
      return;
    }

    const participants = Array.isArray(metadata?.participants) ? metadata.participants : [];
    const admins = participants.filter(member => ['admin', 'superadmin'].includes(member.admin));
    const owner = validUserJid(metadata?.owner)
      ? metadata.owner
      : admins.find(member => member.admin === 'superadmin' && validUserJid(member.id))?.id;
    const adminJids = [...new Set(admins.map(member => member.id).filter(validUserJid))];
    const shownAdmins = adminJids.slice(0, MAX_ADMIN_MENTIONS);
    const mentions = [...new Set([...(owner ? [owner] : []), ...shownAdmins])];
    const description = String(metadata?.desc || 'No group description available.')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 800);

    const adminLines = shownAdmins.length
      ? shownAdmins.map(jid => `• @${jidLabel(jid)}`)
      : ['No group admins were found.'];
    if (adminJids.length > MAX_ADMIN_MENTIONS) {
      adminLines.push(`Showing ${MAX_ADMIN_MENTIONS} of ${adminJids.length} admins to limit mentions.`);
    }

    const lines = [
      `Group ID: ${metadata?.id || from}`,
      `Name: ${metadata?.subject || 'Unknown'}`,
      `Description: ${description}`,
      `Members: ${participants.length}`,
      `Owner: ${owner ? `@${jidLabel(owner)}` : 'Not available'}`,
      `Admins (${admins.length}):`,
      ...adminLines
    ];
    const caption = redDragon('GROUP INFORMATION', lines, footer);
    const sendOptions = { quoted: msg };
    const content = mentions.length ? { mentions } : {};

    // A group photo is optional; metadata remains available as a text-only reply.
    try {
      const pictureUrl = await socket.profilePictureUrl(from, 'image');
      if (pictureUrl) {
        await socket.sendMessage(from, {
          image: { url: pictureUrl },
          caption,
          ...content
        }, sendOptions);
        return;
      }
    } catch (error) {
      console.error('[GROUPINFO2] Could not retrieve or send the group picture:', error);
    }

    await socket.sendMessage(from, { text: caption, ...content }, sendOptions);
  }
};
