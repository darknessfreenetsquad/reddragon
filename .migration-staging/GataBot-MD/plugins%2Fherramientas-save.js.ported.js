'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');

function findProjectRoot(start) {
  let current = path.resolve(start);
  while (true) {
    if (fs.existsSync(path.join(current, 'local-store.js')) &&
        fs.existsSync(path.join(current, 'lib', 'response-style.js'))) return current;
    const parent = path.dirname(current);
    if (parent === current) return path.resolve(start, '..');
    current = parent;
  }
}

const PROJECT_ROOT = findProjectRoot(__dirname);
const DATA_DIR = require(path.join(PROJECT_ROOT, 'local-store')).DATA_DIR;
const { redDragon } = require(path.join(PROJECT_ROOT, 'lib', 'response-style'));
const GLOBAL_FILE = path.join(DATA_DIR, 'global-content.json');
const LOCAL_FILE = path.join(DATA_DIR, 'local-content.json');
const MAX_MEDIA_BYTES = 20 * 1024 * 1024;
const MAX_RECORDS_PER_SCOPE = 250;
let pendingWrite = Promise.resolve();

function readJson(file) {
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    console.error(`Could not read saved-content file ${path.basename(file)}:`, error.message);
    return {};
  }
}

function writeJson(file, value) {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const temporary = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(temporary, file);
}

function serializedWrite(operation) {
  const result = pendingWrite.catch(() => {}).then(operation);
  pendingWrite = result;
  return result;
}

function normalizeMessage(message) {
  let current = message;
  for (let depth = 0; depth < 5 && current && typeof current === 'object'; depth += 1) {
    const wrapper = current.ephemeralMessage || current.viewOnceMessage ||
      current.viewOnceMessageV2 || current.viewOnceMessageV2Extension;
    if (!wrapper?.message) break;
    current = wrapper.message;
  }
  return current || {};
}

function messagePayload(message) {
  const normalized = normalizeMessage(message);
  if (typeof normalized.conversation === 'string') {
    return { type: 'text', payload: normalized.conversation };
  }
  for (const [key, value] of Object.entries(normalized)) {
    if (!value || typeof value !== 'object') continue;
    if (key.endsWith('Message')) return { type: key, payload: value };
  }
  return null;
}

function splitKeywords(value) {
  const result = String(value || '').split(',').map(item => item.trim().toLowerCase()).filter(Boolean);
  if (!result.length || result.length > 10 || result.some(item => item.length > 80)) {
    throw new Error('Provide between 1 and 10 keywords, each no longer than 80 characters.');
  }
  if (result.some(item => ['__proto__', 'prototype', 'constructor'].includes(item))) {
    throw new Error('That keyword is reserved and cannot be saved.');
  }
  return result;
}

function findQuotedMessage(msg) {
  const message = normalizeMessage(msg?.message || {});
  return message.extendedTextMessage?.contextInfo?.quotedMessage ||
    message.imageMessage?.contextInfo?.quotedMessage ||
    message.videoMessage?.contextInfo?.quotedMessage ||
    message.documentMessage?.contextInfo?.quotedMessage || null;
}

async function downloadMedia(payload, type) {
  const mediaType = type.replace(/Message$/i, '').toLowerCase();
  const stream = await downloadContentFromMessage(payload, mediaType);
  if (stream && typeof stream.on === 'function') stream.on('error', () => {});
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > MAX_MEDIA_BYTES) throw new Error('Media exceeds the 20 MB save limit.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function safeCaption(payload) {
  return payload.caption || payload.fileName || '';
}

async function quotedContent(quoted, creator, value, hasSeparator, keywords, requiredKeywords) {
  const found = messagePayload(quoted);
  if (!found) throw new Error('The replied-to message type is not supported.');
  const { type, payload } = found;
  const caption = hasSeparator ? value : safeCaption(payload);

  if (['imageMessage', 'videoMessage', 'stickerMessage', 'audioMessage', 'documentMessage'].includes(type)) {
    const buffer = await downloadMedia(payload, type);
    const mime = payload.mimetype || '';
    const mediaType = type === 'stickerMessage' || mime === 'image/webp' ? 'sticker' :
      type === 'imageMessage' ? 'image' :
      type === 'videoMessage' && payload.gifPlayback ? 'gif' :
      type === 'videoMessage' ? 'video' :
      type === 'audioMessage' ? 'audio' : 'document';
    const record = {
      type: mediaType,
      data: buffer.toString('base64'),
      caption,
      creator,
      mimetype: mime,
      fileName: payload.fileName || '',
      isAnimated: type === 'stickerMessage' ? Boolean(payload.isAnimated) : false
    };
    if (hasSeparator) record.requiredKeywords = requiredKeywords;
    else record.keywords = keywords;
    return record;
  }

  if (type === 'locationMessage' || type === 'liveLocationMessage') {
    const record = {
      type: 'location',
      latitude: payload.degreesLatitude,
      longitude: payload.degreesLongitude,
      caption: caption || payload.name || '',
      creator
    };
    if (hasSeparator) record.requiredKeywords = requiredKeywords;
    else record.keywords = keywords;
    return record;
  }

  if (type === 'contactMessage' || type === 'contactsArrayMessage') {
    const vcard = payload.vcard || payload.contacts?.[0]?.vcard;
    if (!vcard) throw new Error('The replied-to contact does not contain a valid vCard.');
    const record = { type: 'contact', vcard, caption: caption || payload.displayName || '', creator };
    if (hasSeparator) record.requiredKeywords = requiredKeywords;
    else record.keywords = keywords;
    return record;
  }

  if (type === 'buttonsMessage' || type === 'templateMessage') {
    const record = {
      type: 'buttons',
      text: payload.contentText || payload.text || '',
      buttons: (payload.buttons || []).map(button => ({
        buttonId: button.buttonId,
        buttonText: button.buttonText?.displayText || button.displayText || ''
      })),
      caption,
      creator
    };
    if (hasSeparator) record.requiredKeywords = requiredKeywords;
    else record.keywords = keywords;
    return record;
  }

  const quotedText = type === 'text' ? payload : payload.text || payload.caption || '';
  if (typeof quotedText !== 'string' || !quotedText.trim()) {
    throw new Error('The replied-to message does not contain supported text.');
  }
  const urlMatch = quotedText.match(/^(https?:\/\/[^\s]+)/i);
  if (urlMatch && !hasSeparator) {
    return {
      type: 'link',
      url: urlMatch[0],
      caption: quotedText.slice(urlMatch[0].length).trim(),
      creator,
      keywords
    };
  }
  const record = {
    type: 'text',
    value: hasSeparator ? value : quotedText,
    mentions: payload.contextInfo?.mentionedJid || [],
    creator
  };
  if (hasSeparator) record.requiredKeywords = requiredKeywords;
  else record.keywords = keywords;
  return record;
}

function usage(prefix, command) {
  return [
    `Usage: ${prefix}${command} <keyword> (reply to content)`,
    `${prefix}${command} <content> - <required keywords>`,
    `To save media, reply to the message and provide one or more comma-separated keywords.`,
    `Sticker-to-command execution is not supported by this bot's plugin runtime.`
  ];
}

module.exports = {
  commands: ['guardar', 'save', 'setcmd', 'addcmd'],
  async run(ctx) {
    const { socket, from, msg, args = [], prefix = '.', footer, command = 'save', isOwner = false } = ctx;
    const input = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
    const reply = async (title, lines) => socket.sendMessage(from, {
      text: redDragon(title, lines, footer)
    }, { quoted: msg });

    if (!input) {
      await reply('SAVE CONTENT', usage(prefix, command));
      return;
    }

    const hasSeparator = /[-|]/.test(input);
    const pieces = input.split(/[-|]/).map(part => part.trim());
    const quoted = findQuotedMessage(msg);
    if (!quoted && !hasSeparator) {
      await reply('SAVE CONTENT', usage(prefix, command));
      return;
    }

    let keywords = null;
    let requiredKeywords = null;
    let record;
    try {
      if (quoted) {
        if (hasSeparator) requiredKeywords = splitKeywords(pieces[1]);
        else keywords = splitKeywords(input);
        record = await quotedContent(quoted, ctx.sender || '', pieces[0], hasSeparator, keywords, requiredKeywords);
      } else {
        requiredKeywords = splitKeywords(pieces[1]);
        record = {
          type: 'text',
          value: pieces[0],
          requiredKeywords,
          mentions: [],
          creator: ctx.sender || ''
        };
      }
    } catch (error) {
      await reply('SAVE CONTENT', [error.message]);
      return;
    }

    try {
      const key = (record.keywords || record.requiredKeywords || [])[0];
      if (!key) throw new Error('A keyword is required to save this content.');
      await serializedWrite(async () => {
        if (isOwner) {
          const globalContent = readJson(GLOBAL_FILE);
          if (!Object.prototype.hasOwnProperty.call(globalContent, key) && Object.keys(globalContent).length >= MAX_RECORDS_PER_SCOPE) {
            throw new Error(`The global saved-content limit (${MAX_RECORDS_PER_SCOPE}) has been reached.`);
          }
          globalContent[key] = record;
          writeJson(GLOBAL_FILE, globalContent);
        } else {
          const localContent = readJson(LOCAL_FILE);
          if (!from) throw new Error('The current chat could not be identified.');
          if (!localContent[from]) localContent[from] = { savedContent: {} };
          if (!localContent[from].savedContent || typeof localContent[from].savedContent !== 'object') {
            localContent[from].savedContent = {};
          }
          const saved = localContent[from].savedContent;
          if (!Object.prototype.hasOwnProperty.call(saved, key) && Object.keys(saved).length >= MAX_RECORDS_PER_SCOPE) {
            throw new Error(`This chat's saved-content limit (${MAX_RECORDS_PER_SCOPE}) has been reached.`);
          }
          saved[key] = record;
          writeJson(LOCAL_FILE, localContent);
        }
      });
      const scope = isOwner ? 'globally' : 'for this chat';
      const rule = record.requiredKeywords ? 'All listed keywords are required.' : 'Any listed keyword may match.';
      await reply('CONTENT SAVED', [
        `Saved keyword(s): ${(record.keywords || record.requiredKeywords).join(', ')}`,
        `Storage: ${scope}.`,
        `Content type: ${record.type}.`,
        rule,
        ...(record.type === 'sticker' ? ['The saved sticker is stored as content only; sticker command dispatch is not enabled.'] : [])
      ]);
      try {
        await socket.sendMessage(from, { react: { text: '✅', key: msg.key } });
      } catch (_) {
        // Reactions are optional; the saved content and confirmation remain successful.
      }
    } catch (error) {
      await reply('SAVE CONTENT', [error.message || 'Could not save this content.']);
    }
  }
};
