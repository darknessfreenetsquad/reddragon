'use strict';

// Group and channel link inspector, adapted for REDDRAGON's CommonJS plugin loader.
// This plugin only reads metadata; it does not join groups or change group settings.

const commands = ['inspect2', 'superinspect2', 'revisar2', 'inspeccionar2'];

const LINK_PATTERNS = {
  channel: /(?:https?:\/\/)?(?:www\.)?(?:chat\.|wa\.)?whatsapp\.com\/channel\/([0-9A-Za-z]{22,24})/i,
  group: /(?:https?:\/\/)?(?:www\.)?(?:chat\.|wa\.)?whatsapp\.com\/(?:invite\/|joinchat\/)?([0-9A-Za-z]{20,24})/i,
};

const FIELD_LABELS = {
  id: 'Identifier',
  state: 'Status',
  creation_time: 'Created',
  name_time: 'Name last changed',
  name: 'Name',
  description_time: 'Description last changed',
  description: 'Description',
  invite: 'Invite link',
  handle: 'Handle',
  picture: 'Picture',
  reaction_codes: 'Reactions',
  subscribers: 'Subscribers',
  verification: 'Verification',
  linked_parent: 'Linked community',
  subject_owner: 'Name changed by',
  subject_time: 'Name last changed',
  desc_owner: 'Description changed by',
  desc_id: 'Description identifier',
  owner: 'Created by',
  creation: 'Created',
  size: 'Member count',
  announce: 'Announcements',
  is_community: 'Is a community',
  is_community_announce: 'Community announcement channel',
  join_approval_mode: 'Member approval required',
  member_add_mode: 'Members can add future members',
  ephemeral_duration: 'Disappearing-message duration (seconds)',
};

const VALUE_LABELS = {
  ACTIVE: 'Active',
  GEOSUSPENDED: 'Region-restricted',
  SUSPENDED: 'Suspended',
  ALL: 'All reactions allowed',
  BASIC: 'Basic reactions allowed',
  NONE: 'Reactions disabled',
  VERIFIED: 'Verified',
  UNVERIFIED: 'Not verified',
  ON: 'On',
  OFF: 'Off',
  UNDEFINED: 'Not specified',
  true: 'Yes',
  false: 'No',
};

function formatDate(value) {
  if (value === null || value === undefined || value === '') return 'Not available';
  let timestamp = Number(value);
  if (!Number.isFinite(timestamp)) return String(value);
  if (timestamp < 1e10) timestamp *= 1000;
  else if (timestamp > 1e12) timestamp /= 1000;
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? 'Not available' : date.toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' });
}

function displayValue(key, value) {
  if (value === null || value === undefined || value === '') return 'Not available';
  const normalizedKey = String(key).toLowerCase().replace(/([a-z])([A-Z])/g, '$1_$2');
  if (['creation', 'creation_time', 'name_time', 'description_time', 'subject_time'].includes(normalizedKey)) {
    return formatDate(value);
  }
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string' && VALUE_LABELS[value]) return VALUE_LABELS[value];
  if (typeof value === 'object') return 'Available';
  return String(value);
}

function labelFor(key) {
  const normalized = String(key).replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase();
  return FIELD_LABELS[normalized] || normalized.replace(/_/g, ' ').replace(/^./, (letter) => letter.toUpperCase());
}

function cleanText(value) {
  return String(value || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
}

function extractInput(ctx) {
  const fromArgs = Array.isArray(ctx.args) ? ctx.args.join(' ') : '';
  if (fromArgs.trim()) return fromArgs.trim();
  if (typeof ctx.text === 'string' && ctx.text.trim()) return ctx.text.trim();
  return '';
}

function participantJid(participant) {
  const jid = participant && (participant.id || participant.jid);
  return typeof jid === 'string' ? jid : '';
}

function groupReport(metadata, profileUrl) {
  const lines = ['*REDDRAGON · Group inspector*', ''];
  const add = (label, value) => {
    const rendered = typeof value === 'boolean' ? (value ? 'Yes' : 'No') : value;
    lines.push(`*${label}:* ${rendered === null || rendered === undefined || rendered === '' ? 'Not available' : cleanText(rendered)}`);
  };
  add('Group name', metadata.subject);
  add('Group identifier', metadata.id);
  add('Created by', metadata.owner);
  add('Created', displayValue('creation', metadata.creation));
  add('Name last changed by', metadata.subjectOwner);
  add('Name last changed', displayValue('subject_time', metadata.subjectTime));
  add('Description', metadata.desc);
  add('Description identifier', metadata.descId);
  add('Description last changed by', metadata.descOwner);
  add('Group picture', profileUrl || 'Not available');
  add('Member count', metadata.size);
  add('Linked community', metadata.linkedParent);
  add('Group type', metadata.isCommunity ? 'Community' : 'Standard group');
  add('Announcements only', metadata.announce);
  add('Member approval required', metadata.joinApprovalMode);
  add('Disappearing-message duration (seconds)', metadata.ephemeralDuration);

  // Do not expose invite codes or enumerate group members/admins in a chat reply.
  const admins = Array.isArray(metadata.participants)
    ? metadata.participants.filter((item) => item && (item.admin === 'admin' || item.admin === 'superadmin')).length
    : null;
  if (admins !== null) add('Administrator count', admins);
  return lines.join('\n');
}

function flattenNewsletter(metadata) {
  const lines = ['*REDDRAGON · Channel inspector*', ''];
  const omitted = new Set(['preview', 'viewer_metadata', 'viewerMetadata', 'picture']);
  let count = 0;
  const visit = (object, prefix, depth) => {
    if (!object || typeof object !== 'object' || depth > 3 || count >= 40) return;
    for (const [key, value] of Object.entries(object)) {
      if (omitted.has(key) || value === null || value === undefined) continue;
      if (typeof value === 'object') {
        if (Array.isArray(value)) continue;
        visit(value, prefix ? `${prefix}_${key}` : key, depth + 1);
        continue;
      }
      const fullKey = prefix ? `${prefix}_${key}` : key;
      const label = labelFor(fullKey);
      const rendered = displayValue(fullKey, value);
      lines.push(`*${label}:* ${cleanText(rendered) || 'Not available'}`);
      count += 1;
    }
  };
  visit(metadata, '', 0);
  if (count === 0) lines.push('No public channel details were returned.');
  return lines.join('\n');
}

function getResponseStyle(text) {
  // The helper is optional so the staged plugin also works if the export shape differs.
  try {
    const styleModule = require('../lib/response-style.js');
    const redDragon = styleModule && (styleModule.redDragon || styleModule.default || styleModule);
    if (typeof redDragon === 'function') {
      const styled = redDragon(text);
      if (typeof styled === 'string' && styled.trim()) return styled;
    }
  } catch (_) {
    // Fall back to the readable inline layout if the helper is unavailable.
  }
  return text;
}

async function sendText(ctx, text, mentions = []) {
  const { socket, from, msg } = ctx;
  const footer = typeof ctx.footer === 'string' && ctx.footer.trim() ? `\n\n${ctx.footer.trim()}` : '';
  const body = getResponseStyle(`${text}${footer}`);
  const payload = { text: body };
  if (mentions.length) payload.contextInfo = { mentionedJid: mentions };
  await socket.sendMessage(from, payload, msg ? { quoted: msg } : undefined);
}

async function run(ctx) {
  const { socket, from, isGroup, groupMetadata } = ctx;
  const input = extractInput(ctx);
  const channelMatch = input.match(LINK_PATTERNS.channel);

  if (channelMatch) {
    if (typeof socket.newsletterMetadata !== 'function') {
      return sendText(ctx, '*Channel inspection is unavailable:* this Baileys socket does not provide newsletterMetadata.');
    }
    let metadata;
    try {
      metadata = await socket.newsletterMetadata('invite', channelMatch[1]);
    } catch (_) {
      metadata = null;
    }
    if (!metadata) return sendText(ctx, '*No channel information was found.* Check that the WhatsApp channel link is valid.');
    const report = flattenNewsletter(metadata);
    const channelId = typeof metadata.id === 'string' ? metadata.id : '';
    const mentions = [];
    await sendText(ctx, report, mentions);
    // The channel identifier is already included in the report where returned.
    return;
  }

  const groupMatch = input.match(LINK_PATTERNS.group);
  let metadata = null;
  if (groupMatch && typeof socket.groupGetInviteInfo === 'function') {
    try {
      metadata = await socket.groupGetInviteInfo(groupMatch[1]);
    } catch (_) {
      return sendText(ctx, '*No group information was found.* Check that the WhatsApp group link is valid.');
    }
  } else if (!groupMatch && isGroup) {
    metadata = groupMetadata || (typeof socket.groupMetadata === 'function' ? await socket.groupMetadata(from).catch(() => null) : null);
  } else if (groupMatch && typeof socket.groupGetInviteInfo !== 'function') {
    return sendText(ctx, '*Group link inspection is unavailable:* this Baileys socket does not provide groupGetInviteInfo.');
  }

  if (metadata) {
    let profileUrl = '';
    if (metadata.id && typeof socket.profilePictureUrl === 'function') {
      profileUrl = await socket.profilePictureUrl(metadata.id, 'image').catch(() => '');
    }
    const report = groupReport(metadata, profileUrl);
    const mentions = [];
    for (const value of [metadata.owner, metadata.subjectOwner, metadata.descOwner]) {
      const jid = typeof value === 'string' && value.includes('@') ? value : '';
      if (jid && !mentions.includes(jid)) mentions.push(jid);
    }
    return sendText(ctx, report, mentions);
  }

  return sendText(ctx, '*Send a WhatsApp group invite link, a channel link, or run this command inside a group to inspect its metadata. No link or group context was found.*');
}

module.exports = { commands, async run(ctx) { return run(ctx); } };
