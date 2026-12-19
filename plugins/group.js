'use strict';

const axios = require('axios');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const { redDragon } = require('../lib/response-style');
const { toSticker } = require('./converter');

const NEWSLETTER_JID = process.env.NEWSLETTER_JID || '120363427119111004@newsletter';

function jidFromValue(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  if (raw.includes('@')) return raw;
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 8 ? `${digits}@s.whatsapp.net` : null;
}

function unwrapMessageContent(message) {
  let content = message || {};
  for (let i = 0; i < 8 && content; i++) {
    const wrapper = content.ephemeralMessage ||
      content.viewOnceMessage ||
      content.viewOnceMessageV2 ||
      content.viewOnceMessageV2Extension ||
      content.documentWithCaptionMessage;
    if (wrapper?.message) {
      content = wrapper.message;
      continue;
    }
    break;
  }
  return content;
}

function contextInfo(msg) {
  const content = unwrapMessageContent(msg?.message);
  return content?.extendedTextMessage?.contextInfo ||
    content?.imageMessage?.contextInfo ||
    content?.videoMessage?.contextInfo ||
    content?.documentMessage?.contextInfo ||
    content?.audioMessage?.contextInfo ||
    content?.stickerMessage?.contextInfo || {};
}

function mentionedOrQuoted(ctx) {
  const info = contextInfo(ctx.msg);
  const values = [...(info.mentionedJid || [])];
  // A reply's quoted sender is normally in participant. Include alternate
  // phone/LID fields because WhatsApp may identify the same member differently.
  values.push(
    info.participant,
    info.participantAlt,
    info.remoteJid,
    info.remoteJidAlt,
    info.senderPn,
    info.senderLid
  );
  return values.map(jidFromValue).filter(Boolean);
}

function unique(values) {
  return [...new Set(values)];
}

function jidIdentitySet(values) {
  const keys = new Set();
  for (const value of values.flat().filter(Boolean)) {
    const raw = String(value).trim();
    if (!raw) continue;
    keys.add(raw.split(':')[0].toLowerCase());
    const digits = raw.split('@')[0].split(':')[0].replace(/\D/g, '');
    if (digits.length >= 8) keys.add(digits);
  }
  return keys;
}

function participantHasIdentity(participant, identities) {
  const aliases = jidIdentitySet([
    participant?.id, participant?.jid, participant?.lid,
    participant?.phoneNumber, participant?.phone_number,
    participant?.pn, participant?.jidAlt
  ]);
  return [...aliases].some(value => identities.has(value));
}

async function requireGroupAdmin(ctx, botAction = true) {
  const { socket, from, msg, isGroup, footer } = ctx;
  if (!isGroup) {
    await socket.sendMessage(from, { text: redDragon('GROUP COMMAND', ['This command only works inside a WhatsApp group.'], footer) }, { quoted: msg });
    return false;
  }

  // Always verify permissions against fresh WhatsApp metadata. Cached flags can
  // remain stale after an admin is demoted or the bot loses admin privileges.
  let metadata;
  try {
    metadata = await socket.groupMetadata(from);
  } catch (error) {
    console.error('Group admin verification failed:', error.message);
    await socket.sendMessage(from, { text: redDragon('GROUP COMMAND', ['Unable to verify current group permissions. Try again shortly.'], footer) }, { quoted: msg });
    return false;
  }

  const participants = metadata?.participants || [];
  const senderIdentities = jidIdentitySet([
    ctx.sender, ctx.msg?.key?.participant, ctx.msg?.key?.participantAlt,
    ctx.msg?.key?.senderPn, ctx.msg?.key?.participantPn, ctx.msg?.key?.senderAlt
  ]);
  const botIdentities = jidIdentitySet([
    socket.user?.id, socket.user?.lid, socket.user?.phoneNumber
  ]);

  const senderParticipant = participants.find(participant => participantHasIdentity(participant, senderIdentities));
  const botParticipant = participants.find(participant => participantHasIdentity(participant, botIdentities));
  const senderIsAdmin = Boolean(ctx.isOwner) ||
    ['admin', 'superadmin'].includes(senderParticipant?.admin);
  const botIsAdmin = ['admin', 'superadmin'].includes(botParticipant?.admin);

  if (!senderIsAdmin) {
    await socket.sendMessage(from, { text: redDragon('GROUP COMMAND', ['Only a group admin or bot owner can use this command. WhatsApp could not verify your admin identity; try again after the group member list refreshes.'], footer) }, { quoted: msg });
    return false;
  }
  if (botAction && !botIsAdmin) {
    await socket.sendMessage(from, { text: redDragon('GROUP COMMAND', ['The bot account must be a group admin to change group settings. Promote the bot, then try again.'], footer) }, { quoted: msg });
    return false;
  }
  return true;
}

function participantJid(participant) {
  return participant?.id || participant?.jid || null;
}

function jidIdentity(value) {
  return String(value || '').split('@')[0].split(':')[0].replace(/\D/g, '');
}

async function publishGroupStatus(ctx, metadata, participants) {
  const { socket, from, msg, footer } = ctx;
  const name = metadata.subject || 'WhatsApp group';
  const admins = participants.filter(p => ['admin', 'superadmin'].includes(p.admin)).length;
  const created = metadata.creation
    ? new Date(Number(metadata.creation) * 1000).toLocaleString('en-ZA', { timeZone: 'Africa/Johannesburg' })
    : 'Unknown';
  const description = String(metadata.desc || '').replace(/[\r\n]+/g, ' ').trim();
  const caption = [
    '👥 REDDRAGON GROUP STATUS',
    '',
    `Group: ${name}`,
    `Members: ${participants.length}`,
    `Admins: ${admins}`,
    `Created: ${created}`,
    `Description: ${description || 'No description'}`,
    '',
    'Powered by REDDRAGON'
  ].join('\\n');

  // If the command includes or quotes an image, publish that image with the group details.
  const info = contextInfo(msg);
  const quoted = info.quotedMessage || null;
  const imageMessage = msg?.message?.imageMessage || quoted?.imageMessage;
  let statusContent = { text: caption };
  if (imageMessage) {
    const stream = await downloadContentFromMessage(imageMessage, 'image');
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    const buffer = Buffer.concat(chunks);
    statusContent = { image: buffer, caption };
  }

  const statusJidList = [...new Set(participants
    .map(p => p.id || p.jid)
    .filter(jid => typeof jid === 'string' && jid.includes('@') && !jid.endsWith('@g.us')))];
  if (!statusJidList.length) throw new Error('Could not find group members to share this Status with.');

  await socket.sendMessage('status@broadcast', statusContent, { statusJidList });

  const newsletter = NEWSLETTER_JID;
  if (!newsletter) throw new Error('WhatsApp Status was published, but NEWSLETTER_JID is not configured for channel publishing.');
  await socket.sendMessage(newsletter, statusContent);

  await socket.sendMessage(from, {
    text: redDragon('GROUP STATUS PUBLISHED', [
      'Published to WhatsApp Status for the group members.',
      'Published to your configured WhatsApp Channel.',
      `Group: ${name}`,
      `Members: ${participants.length}`
    ], footer)
  }, { quoted: msg });
}

async function sendGroupStatus(ctx, title, target, text) {
  await ctx.socket.sendMessage(target, {
    text: redDragon(title, [text], ctx.footer)
  }, { quoted: target === ctx.from ? ctx.msg : undefined });
}

module.exports = {
  commands: ['add', 'kick', 'kickall', 'promote', 'demote', 'groupstatus', 'tgstickers', 'mute', 'open', 'adddescription', 'addstgroup', 'addstchannel'],
  async run(ctx) {
    const { socket, from, msg, args, command, footer, groupMetadata } = ctx;

    if (command === 'tgstickers') {
      const url = args[0];
      if (/^https?:\/\//i.test(url || '') && !/t\.me\/addstickers\//i.test(url)) {
        try {
          const response = await axios.get(url, { responseType: 'arraybuffer', timeout: 30000, maxContentLength: 10 * 1024 * 1024 });
          const mime = response.headers?.['content-type'] || 'image/webp';
          if (!mime.startsWith('image/')) throw new Error('The URL did not return an image.');
          await socket.sendMessage(from, { sticker: await toSticker({ buffer: Buffer.from(response.data), mime, fileName: 'telegram-sticker' }) }, { quoted: msg });
          return;
        } catch (error) {
          await socket.sendMessage(from, { text: redDragon('TG STICKERS ERROR', [error.message], footer) }, { quoted: msg });
          return;
        }
      }
      await socket.sendMessage(from, { text: redDragon('TG STICKERS', [
        'Use .tgstickers <direct .webp or image URL>.',
        'Telegram pack pages need a Telegram bot token and are not scraped.'
      ], footer) }, { quoted: msg });
      return;
    }

    if (command === 'addstchannel') {
      if (!ctx.isOwner) {
        await socket.sendMessage(from, { text: redDragon('CHANNEL STATUS', ['Owner only.'], footer) }, { quoted: msg });
        return;
      }
      const target = NEWSLETTER_JID;
      const text = args.join(' ').trim();
      if (!target || !text) {
        await socket.sendMessage(from, { text: redDragon('CHANNEL STATUS', ['Usage: .addstchannel <status text>', 'Set NEWSLETTER_JID first.'], footer) }, { quoted: msg });
        return;
      }
      await sendGroupStatus(ctx, 'CHANNEL STATUS', target, text);
      await socket.sendMessage(from, { text: redDragon('CHANNEL STATUS', ['Status sent successfully.'], footer) }, { quoted: msg });
      return;
    }

    if (command === 'groupstatus') {
      if (!ctx.isGroup) {
        await socket.sendMessage(from, { text: redDragon('GROUP STATUS', ['Run this command inside the group you want to publish.'], footer) }, { quoted: msg });
        return;
      }
      if (!await requireGroupAdmin(ctx, false)) return;
      let metadata = groupMetadata;
      if (!metadata?.participants) {
        try { metadata = await socket.groupMetadata(from); }
        catch (error) {
          console.error('Group status lookup failed:', error.message);
          await socket.sendMessage(from, { text: redDragon('GROUP STATUS', ['Unable to read this group right now. Try again shortly.'], footer) }, { quoted: msg });
          return;
        }
      }
      try {
        await publishGroupStatus(ctx, metadata, metadata.participants || []);
      } catch (error) {
        console.error('[GROUPSTATUS] Publish failed:', error);
        await socket.sendMessage(from, {
          text: redDragon('GROUP STATUS PUBLISH ERROR', [error.message || 'WhatsApp could not publish this update.'], footer)
        }, { quoted: msg });
      }
      return;
    }

    if (!await requireGroupAdmin(ctx, command !== 'addstgroup')) return;

    if (command === 'addstgroup') {
      const text = args.join(' ').trim();
      if (!text) {
        await socket.sendMessage(from, { text: redDragon('GROUP STATUS', ['Usage: .addstgroup <status text>'], footer) }, { quoted: msg });
        return;
      }
      await sendGroupStatus(ctx, 'GROUP STATUS', from, text);
      return;
    }

    if (command === 'adddescription') {
      const description = args.join(' ').trim();
      if (!description) {
        await socket.sendMessage(from, { text: redDragon('GROUP DESCRIPTION', ['Usage: .adddescription <new description>'], footer) }, { quoted: msg });
        return;
      }
      await socket.groupUpdateDescription(from, description);
      await socket.sendMessage(from, { text: redDragon('GROUP DESCRIPTION', ['Description updated.'], footer) }, { quoted: msg });
      return;
    }

    if (command === 'add') {
      const candidates = unique([
        ...mentionedOrQuoted(ctx),
        ...args.map(jidFromValue).filter(Boolean)
      ]);
      let metadata = groupMetadata;
      if (!metadata?.participants) {
        try { metadata = await socket.groupMetadata(from); }
        catch (error) {
          console.error('Add-member metadata lookup failed:', error.message);
          await socket.sendMessage(from, { text: redDragon('ADD MEMBER', ['Unable to read group members right now. Try again shortly.'], footer) }, { quoted: msg });
          return;
        }
      }
      const participants = metadata.participants || [];
      const existing = new Set(participants.map(participant => jidIdentity(participantJid(participant))));
      const botIdentities = new Set([socket.user?.id, socket.user?.lid]
        .map(jidIdentity).filter(Boolean));
      const targets = candidates.filter(jid => /@(s\.whatsapp\.net|lid)$/i.test(jid))
        .filter(jid => !existing.has(jidIdentity(jid)) && !botIdentities.has(jidIdentity(jid)));
      if (!targets.length) {
        await socket.sendMessage(from, { text: redDragon('ADD MEMBER', ['Mention, reply to, or provide the number of a participant who is not already in the group.'], footer) }, { quoted: msg });
        return;
      }
      await socket.groupParticipantsUpdate(from, targets, 'add');
      await socket.sendMessage(from, { text: redDragon('ADD MEMBER', [`Added ${targets.length} participant(s).`], footer) }, { quoted: msg });
      return;
    }

    if (command === 'mute' || command === 'open') {
      await socket.groupSettingUpdate(from, command === 'mute' ? 'announcement' : 'not_announcement');
      await socket.sendMessage(from, { text: redDragon(command === 'mute' ? 'GROUP MUTED' : 'GROUP OPEN', [
        command === 'mute' ? 'Only admins can send messages now.' : 'All participants can send messages now.'
      ], footer) }, { quoted: msg });
      return;
    }

    const candidates = unique([
      ...mentionedOrQuoted(ctx),
      ...args.map(jidFromValue).filter(Boolean)
    ]);
    const participants = groupMetadata?.participants || [];
    const botIdentities = new Set([socket.user?.id, socket.user?.lid]
      .map(jidIdentity).filter(Boolean));
    const protectedJids = new Set(participants.filter(participant =>
      ['admin', 'superadmin'].includes(participant.admin) || botIdentities.has(jidIdentity(participantJid(participant)))
    ).map(participantJid));

    if (command === 'promote' || command === 'demote') {
      let metadata = groupMetadata;
      try {
        // Always refresh participants before changing roles.
        metadata = await socket.groupMetadata(from);
      } catch (error) {
        console.error('Role-change metadata lookup failed:', error.message);
        await socket.sendMessage(from, { text: redDragon('GROUP ROLE', ['Unable to refresh the group member list. Try again shortly.'], footer) }, { quoted: msg });
        return;
      }

      const participantsNow = metadata?.participants || [];
      const candidatesNow = unique([
        ...mentionedOrQuoted(ctx),
        ...args.map(jidFromValue).filter(Boolean)
      ]);
      const targetParticipants = participantsNow.filter(participant =>
        participantHasIdentity(participant, jidIdentitySet(candidatesNow))
      );
      const targets = unique(targetParticipants.map(participantJid).filter(Boolean));
      const groupOwner = metadata?.owner || metadata?.subjectOwner || null;
      const botJids = [socket.user?.id, socket.user?.lid, socket.user?.phoneNumber].filter(Boolean);
      const protectedTargets = jidIdentitySet([groupOwner, ...botJids]);

      if (!targets.length) {
        await socket.sendMessage(from, { text: redDragon(command.toUpperCase(), [
          'Mention, reply to, or provide the number of an existing group participant.',
          'Example: .'+command+' @member'
        ], footer) }, { quoted: msg });
        return;
      }

      const safeTargets = targets.filter(jid => !protectedTargets.has(jid.split('@')[0].split(':')[0]) &&
        !protectedTargets.has(jidIdentity(jid)));
      if (!safeTargets.length) {
        await socket.sendMessage(from, { text: redDragon('GROUP ROLE', ['The group owner and bot account are protected from role changes.'], footer) }, { quoted: msg });
        return;
      }

      const action = command === 'promote' ? 'promote' : 'demote';
      const alreadyInRole = safeTargets.filter(jid => {
        const participant = targetParticipants.find(item => participantHasIdentity(item, jidIdentitySet([jid])));
        return action === 'promote'
          ? ['admin', 'superadmin'].includes(participant?.admin)
          : !['admin', 'superadmin'].includes(participant?.admin);
      });
      if (!alreadyInRole.length) {
        await socket.sendMessage(from, { text: redDragon('GROUP ROLE', [
          action === 'promote' ? 'All selected participants are already admins.' : 'All selected participants are already regular members.'
        ], footer) }, { quoted: msg });
        return;
      }

      let result;
      try {
        result = await socket.groupParticipantsUpdate(from, alreadyInRole, action);
      } catch (error) {
        console.error(`[GROUP ROLE] WhatsApp ${action} failed:`, error);
        await socket.sendMessage(from, { text: redDragon(action.toUpperCase() + ' FAILED', [
          error?.message || 'WhatsApp rejected the group role change.',
          'Check that the bot is a group admin and try again.'
        ], footer) }, { quoted: msg });
        return;
      }

      // Baileys returns per-participant status codes; report partial failures honestly.
      const failed = Array.isArray(result) ? result.filter(item =>
        item?.status && ![200, 202].includes(Number(item.status))
      ) : [];
      const successCount = alreadyInRole.length - failed.length;
      await socket.sendMessage(from, { text: redDragon(action === 'promote' ? 'PROMOTE' : 'DEMOTE', [
        `${action === 'promote' ? 'Promoted' : 'Demoted'} ${successCount} participant(s).`,
        ...(failed.length ? [`${failed.length} participant(s) failed: ${failed.map(item => item.jid || item.id || 'unknown').join(', ')}`] : []),
        ...(!Array.isArray(result) ? ['WhatsApp accepted the request; verify the updated group roles.'] : [])
      ], footer) }, { quoted: msg });
      return;
    }

    if (command === 'kick') {
      const targets = candidates.filter(jid => !protectedJids.has(jid) && !botIdentities.has(jidIdentity(jid)));
      if (!targets.length) {
        await socket.sendMessage(from, { text: redDragon('KICK', ['Mention, reply to, or provide the number of a participant. Admins and the bot are protected.'], footer) }, { quoted: msg });
        return;
      }
      await socket.groupParticipantsUpdate(from, targets, 'remove');
      await socket.sendMessage(from, { text: redDragon('KICK', [`Removed ${targets.length} participant(s).`], footer) }, { quoted: msg });
      return;
    }

    if (command === 'kickall') {
      const targets = participants.map(participantJid).filter(Boolean).filter(jid => !protectedJids.has(jid));
      if (!targets.length) {
        await socket.sendMessage(from, { text: redDragon('KICKALL', ['No removable participants found.'], footer) }, { quoted: msg });
        return;
      }
      await socket.groupParticipantsUpdate(from, targets, 'remove');
      await socket.sendMessage(from, { text: redDragon('KICKALL', [`Removed ${targets.length} non-admin participant(s).`], footer) }, { quoted: msg });
    }
  }
};

module.exports.requireGroupAdmin = requireGroupAdmin;
