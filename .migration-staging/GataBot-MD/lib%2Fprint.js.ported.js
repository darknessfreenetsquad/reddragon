'use strict';

/**
 * Console logger adapted from GataBot-MD's lib/print.js.
 *
 * This is a library utility, not a command plugin. It accepts either the
 * target bot's command context ({ socket, from, msg, ... }) or a raw Baileys
 * WebMessageInfo plus an optional socket. No message is sent or downloaded.
 */

const MESSAGE_TYPE_NAMES = {
  conversation: 'Text',
  extendedTextMessage: 'Text',
  imageMessage: 'Image',
  videoMessage: 'Video',
  audioMessage: 'Audio',
  documentMessage: 'Document',
  stickerMessage: 'Sticker',
  contactMessage: 'Contact',
  contactsArrayMessage: 'Contact list',
  locationMessage: 'Location',
  liveLocationMessage: 'Live location',
  reactionMessage: 'Reaction',
  pollCreationMessage: 'Poll',
  pollUpdateMessage: 'Poll update',
  protocolMessage: 'Protocol event',
  groupInviteMessage: 'Group invitation',
  listMessage: 'List',
  listResponseMessage: 'List response',
  buttonsMessage: 'Buttons',
  buttonsResponseMessage: 'Button response',
  templateMessage: 'Template',
  templateButtonReplyMessage: 'Template button response',
  interactiveMessage: 'Interactive message',
  interactiveResponseMessage: 'Interactive response',
  orderMessage: 'Order',
  productMessage: 'Product',
  ephemeralMessage: 'Ephemeral message',
  viewOnceMessage: 'View-once message',
  viewOnceMessageV2: 'View-once message',
  editedMessage: 'Edited message',
  eventMessage: 'Event',
  call: 'Call'
};

const STUB_TYPE_NAMES = {
  0: 'Unknown event',
  1: 'Message revoked',
  2: 'Encrypted message',
  20: 'Group created',
  21: 'Group name changed',
  22: 'Group picture changed',
  23: 'Group invite link changed',
  24: 'Group description changed',
  25: 'Group restrictions changed',
  26: 'Group messaging permissions changed',
  27: 'Member joined',
  28: 'Member removed',
  29: 'Member promoted to admin',
  30: 'Member demoted from admin',
  31: 'Member invited',
  32: 'Member left',
  145: 'New-member approval setting changed',
  171: 'Member-addition permission changed'
};

function firstDefined(...values) {
  return values.find(value => value !== undefined && value !== null && value !== '');
}

function getContent(message) {
  if (!message || typeof message !== 'object') return {};
  if (message.message && typeof message.message === 'object') return message.message;
  return message;
}

function getMessageType(content) {
  if (!content || typeof content !== 'object') return 'unknown';
  const keys = Object.keys(content).filter(key => key !== 'messageContextInfo');
  return keys[0] || Object.keys(content)[0] || 'unknown';
}

function unwrapPayload(content, type) {
  let payload = content && content[type];
  if (type === 'conversation' && typeof payload === 'string') {
    return { type, payload: { conversation: payload } };
  }
  if (type === 'ephemeralMessage' && payload && payload.message) {
    payload = payload.message;
  }
  if ((type === 'viewOnceMessage' || type === 'viewOnceMessageV2' || type === 'viewOnceMessageV2Extension') && payload && payload.message) {
    const nestedType = getMessageType(payload.message);
    return { type: nestedType, payload: payload.message[nestedType] || {} };
  }
  return { type, payload: payload && typeof payload === 'object' ? payload : {} };
}

function getBody(context, raw, payload, type) {
  const text = firstDefined(
    context && context.text,
    context && context.body,
    raw && raw.text,
    raw && raw.body,
    payload && payload.text,
    payload && payload.caption,
    payload && payload.conversation,
    type === 'conversation' && typeof raw === 'string' ? raw : undefined
  );
  return typeof text === 'string' ? text : '';
}

function getTimestamp(message) {
  const timestamp = message && message.messageTimestamp;
  if (timestamp === undefined || timestamp === null) return new Date();
  const value = typeof timestamp === 'object'
    ? firstDefined(timestamp.low, timestamp.toNumber && timestamp.toNumber())
    : timestamp;
  const date = new Date(Number(value) * 1000);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

function getSize(payload, body) {
  const rawSize = payload && payload.fileLength;
  const size = rawSize && typeof rawSize === 'object'
    ? firstDefined(rawSize.low, rawSize.toNumber && rawSize.toNumber())
    : rawSize;
  if (Number.isFinite(Number(size)) && Number(size) >= 0) return Number(size);
  if (payload && typeof payload.vcard === 'string') return Buffer.byteLength(payload.vcard, 'utf8');
  return Buffer.byteLength(body || '', 'utf8');
}

function formatSize(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1000)), units.length - 1);
  return `${(bytes / (1000 ** index)).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function cleanLine(value) {
  return String(value == null ? '' : value).replace(/[\r\n\u0000-\u001f]+/g, ' ').trim();
}

function formatQuotedMessage(payload, sender) {
  const contextInfo = payload && payload.contextInfo;
  if (!contextInfo || !contextInfo.quotedMessage) return '';
  const quotedBy = cleanLine(firstDefined(contextInfo.participant, sender, 'Unknown sender'));
  return `Reply context: ${quotedBy} replied to a quoted message`;
}

function printMessage(input, fallbackSocket) {
  const context = input && typeof input === 'object' && input.msg
    ? input
    : null;
  const raw = context ? context.msg : input;
  const socket = firstDefined(context && context.socket, fallbackSocket, {});
  const message = raw && typeof raw === 'object' ? raw : {};
  const content = getContent(message);
  const originalType = getMessageType(content);
  const unwrapped = unwrapPayload(content, originalType);
  const payload = unwrapped.payload;
  const type = unwrapped.type;
  const body = getBody(context, raw, payload, type).replace(/\u200e+/g, '');
  const chat = cleanLine(firstDefined(context && context.from, message.key && message.key.remoteJid, message.chat, 'Unknown chat'));
  const sender = cleanLine(firstDefined(message.key && message.key.participant, message.participant, message.key && message.key.remoteJid, message.sender, 'Unknown sender'));
  const timestamp = getTimestamp(message).toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC');
  const typeLabel = MESSAGE_TYPE_NAMES[type] || type.replace(/Message$/, '').replace(/([a-z])([A-Z])/g, '$1 $2') || 'Unknown';
  const size = getSize(payload, body);
  const lines = [
    `Time: ${timestamp}`,
    `Chat: ${chat}`,
    `Sender: ${sender}`,
    `Type: ${typeLabel}`,
    `Size: ${formatSize(size)}`
  ];

  if (message.messageStubType !== undefined && message.messageStubType !== null) {
    lines.push(`Action: ${STUB_TYPE_NAMES[message.messageStubType] || `Event ${message.messageStubType}`}`);
  }

  const mentioned = firstDefined(payload && payload.contextInfo && payload.contextInfo.mentionedJid, context && context.mentionedJid);
  if (Array.isArray(mentioned) && mentioned.length) {
    lines.push(`Mentions: ${mentioned.map(cleanLine).join(', ')}`);
  }

  const quote = formatQuotedMessage(payload, sender);
  if (quote) lines.push(quote);

  if (body) lines.push(`Message: ${body}`);
  const fileName = firstDefined(payload.fileName, payload.displayName);
  if (fileName) lines.push(`File: ${cleanLine(fileName)}`);
  if (type === 'audioMessage' && Number.isFinite(Number(payload.seconds))) {
    const seconds = Math.max(0, Number(payload.seconds));
    lines.push(`Audio duration: ${Math.floor(seconds / 60).toString().padStart(2, '0')}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`);
  }

  // This utility writes diagnostics to the local console only; it never sends
  // the formatted text to a chat. REDDRAGON's redDragon helper is designed for
  // user-facing chat replies and computes plugin counts, so it is not invoked
  // for this terminal-only logger.
  const header = `╭─ RED DRAGON · ${typeLabel} ─────────────────`;
  const output = [header, ...lines.map(line => `│ ${cleanLine(line)}`), '╰────────────────────────────────────────'].join('\n');
  console.log(output);
  return output;
}

module.exports = printMessage;
module.exports.printMessage = printMessage;
module.exports.MESSAGE_TYPE_NAMES = MESSAGE_TYPE_NAMES;
module.exports.STUB_TYPE_NAMES = STUB_TYPE_NAMES;
