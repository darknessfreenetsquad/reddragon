
'use strict';

const fs = require('fs');
const path = require('path');
const { redDragon } = require('../lib/response-style');
const localStore = require('../local-store');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const axios = require('axios');

const DATA_DIR = localStore.DATA_DIR;
const CONFIG_PATH = path.join(DATA_DIR, 'protection.json');
const store = new Map();

const MAX_STORED_MESSAGES = 500;
const MESSAGE_TTL = 24 * 60 * 60 * 1000;

let cachedConfig = null;
let cachedMtimeMs = -1;

function config() {
  try {
    const mtimeMs = fs.statSync(CONFIG_PATH).mtimeMs;
    if (cachedConfig && cachedMtimeMs === mtimeMs) return cachedConfig;

    cachedConfig = {
      antidelete: false,
      antilink: false,
      antilinkAction: 'delete',
      antilinkAutoKick: false,
      antiporn: false,
      ...JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'))
    };
    cachedMtimeMs = mtimeMs;
  } catch {
    cachedConfig ||= {
      antidelete: false,
      antilink: false,
      antilinkAction: 'delete',
      antilinkAutoKick: false,
      antiporn: false
    };
  }

  return cachedConfig;
}

function save(value) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(value, null, 2));
  cachedConfig = value;

  try {
    cachedMtimeMs = fs.statSync(CONFIG_PATH).mtimeMs;
  } catch {
    cachedMtimeMs = -1;
  }
}

function unwrap(message) {
  let content = message;

  for (let i = 0; i < 8; i++) {
    const nested =
      content?.ephemeralMessage?.message ||
      content?.viewOnceMessage?.message ||
      content?.viewOnceMessageV2?.message ||
      content?.viewOnceMessageV2Extension?.message ||
      content?.documentWithCaptionMessage?.message ||
      content?.editedMessage?.message;

    if (!nested) break;
    content = nested;
  }

  return content || {};
}

function textOf(msg) {
  const m = unwrap(msg?.message);

  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.documentMessage?.caption ||
    m.buttonsResponseMessage?.selectedButtonId ||
    m.listResponseMessage?.singleSelectReply?.selectedRowId ||
    ''
  );
}

function ownerJid(socket) {
  const id = String(socket.user?.id || '').split(':')[0];
  if (!id) return null;
  return `${id.split('@')[0]}@s.whatsapp.net`;
}

function isLink(text) {
  return /https?:\/\/\S+|www\.\S+|(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?/i.test(text);
}

function cleanupStore() {
  const now = Date.now();

  for (const [id, saved] of store) {
    if (now - saved.at > MESSAGE_TTL) store.delete(id);
  }

  while (store.size > MAX_STORED_MESSAGES) {
    store.delete(store.keys().next().value);
  }
}

async function run(ctx) {
  const {
    socket, from, msg, args, command, footer,
    isOwner, isGroupAdmin
  } = ctx;

  const current = config();

  if (command === 'antidelete') {
    if (!isOwner) {
      return socket.sendMessage(from, {
        text: redDragon('ANTIDELETE', ['Owner only.'], footer)
      }, { quoted: msg });
    }

    const action = String(args[0] || '').toLowerCase();

    if (!['on', 'off'].includes(action)) {
      return socket.sendMessage(from, {
        text: redDragon('ANTIDELETE', [
          `Status: ${current.antidelete ? 'ON' : 'OFF'}`,
          'Usage: .antidelete on|off'
        ], footer)
      }, { quoted: msg });
    }

    current.antidelete = action === 'on';
    save(current);

    return socket.sendMessage(from, {
      text: redDragon('ANTIDELETE', [
        `Anti-delete ${action === 'on' ? 'enabled' : 'disabled'}.`
      ], footer)
    }, { quoted: msg });
  }

  if (command === 'antiporn') {
    if (!isGroupAdmin && !isOwner) {
      return socket.sendMessage(from, {
        text: redDragon('ANTI-PORN', ['Only group admins or the bot owner can change this setting.'], footer)
      }, { quoted: msg });
    }
    const action = String(args[0] || '').toLowerCase();
    if (!['on', 'off'].includes(action)) {
      return socket.sendMessage(from, {
        text: redDragon('ANTI-PORN', [
          `Status: ${current.antiporn ? 'ON' : 'OFF'}`,
          'Usage: .antiporn on|off',
          'Requires PORN_DETECTOR_API_KEY in the backend environment.'
        ], footer)
      }, { quoted: msg });
    }
    current.antiporn = action === 'on';
    save(current);
    return socket.sendMessage(from, {
      text: redDragon('ANTI-PORN', [
        `Automatic image-link scan ${action === 'on' ? 'enabled' : 'disabled'}.`,
        ...(action === 'on' && !process.env.PORN_DETECTOR_API_KEY
          ? ['Warning: detector API key is missing; scanning will not run until configured.']
          : [])
      ], footer)
    }, { quoted: msg });
  }

  if (!isGroupAdmin && !isOwner) {\n      return socket.sendMessage(from, { text: redDragon('ANTI-PORN', ['Only group admins or the bot owner can change this setting.'], footer) }, { quoted: msg });\n    }\n    const action = String(args[0] || '').toLowerCase();\n    if (!['on', 'off'].includes(action)) {\n      return socket.sendMessage(from, { text: redDragon('ANTI-PORN', [\n        `Status: ${current.antiporn ? 'ON' : 'OFF'}`,\n        'Usage: .antiporn on|off',\n        'Requires PORN_DETECTOR_API_KEY in the backend environment.'\n      ], footer) }, { quoted: msg });\n    }\n    current.antiporn = action === 'on';\n    save(current);\n    return socket.sendMessage(from, { text: redDragon('ANTI-PORN', [\n      `Automatic image-link scan ${action === 'on' ? 'enabled' : 'disabled'}.`,\n      ...(action === 'on' && !process.env.PORN_DETECTOR_API_KEY ? ['Warning: detector API key is missing; scanning will not run until configured.'] : [])\n    ], footer) }, { quoted: msg });\n  }\n\n  if (!isGroupAdmin && !isOwner) {
    return socket.sendMessage(from, {
      text: redDragon('ANTILINK', [
        'Only group admins or the owner can use this command.'
      ], footer)
    }, { quoted: msg });
  }

  const action = String(args[0] || '').toLowerCase();

  if (action === 'on' || action === 'off') {
    current.antilink = action === 'on';
  } else if (action === 'kick' && ['on', 'off'].includes(String(args[1] || '').toLowerCase())) {
    current.antilinkAutoKick = String(args[1]).toLowerCase() === 'on';
  } else if (action === 'kick' || action === 'nokick') {
    current.antilinkAutoKick = action === 'kick';
  } else if (
    action === 'set' &&
    ['delete', 'warn'].includes(String(args[1] || '').toLowerCase())
  ) {
    current.antilinkAction = args[1].toLowerCase();
  } else {
    return socket.sendMessage(from, {
      text: redDragon('ANTILINK', [
        `Status: ${current.antilink ? 'ON' : 'OFF'}`,
        `Action: ${current.antilinkAction}`,
        `Auto-kick: ${current.antilinkAutoKick ? 'ON' : 'OFF'}`,
        'Usage: .antilink on|off',
        '.antilink set delete|warn',
        '.antilink kick on|off'
      ], footer)
    }, { quoted: msg });
  }

  save(current);

  await socket.sendMessage(from, {
    text: redDragon('ANTILINK', [
      `Antilink ${action === 'set'
        ? `action set to ${current.antilinkAction}`
        : action === 'on' ? 'enabled' : 'disabled'}.`
    ], footer)
  }, { quoted: msg });
}

async function onMessage(socket, msg) {
  // Baileys can deliver a revoke as a new protocol-message upsert, not only
  // as a messages.update event. Handle both event shapes.
  const protocol = unwrap(msg?.message)?.protocolMessage;
  if (protocol?.type === 0 && protocol.key) {
    await onRevocation(socket, { message: { protocolMessage: { key: protocol.key } } });
    return;
  }
  if (!msg?.key?.id) return;

  const current = config();
  const isStatus = msg.key.remoteJid === 'status@broadcast';

  // Keep status updates too, so a later revoke event can be reported
  // through the same .antidelete setting as ordinary deleted messages.
  if (current.antidelete && msg.message) {
    const saved = {
      msg,
      from: isStatus ? 'WhatsApp Status' : msg.key.remoteJid,
      sender: msg.key.participant || msg.key.remoteJid,
      isStatus,
      recoveredMedia: null,
      mediaRecoveryError: null,
      at: Date.now()
    };
    store.set(msg.key.id, saved);
    cleanupStore();

    // Cache media while the original message is still fresh. Revoke events may
    // arrive hours later, after WhatsApp's media URL/directPath has expired.
    // Keep the recovery in-memory and bounded; the original caption stays
    // attached to image/video/document media in recoverDeletedMedia().
    if (!isStatus && ['imageMessage', 'videoMessage', 'audioMessage', 'documentMessage', 'stickerMessage'].some(type => unwrap(msg.message)?.[type])) {
      // Keep a small memory budget: only cache a few media payloads at once.
      // Oversized media can still be attempted when the revoke event arrives.
      if ([...store.values()].filter(item => item.recoveredMedia).length < 4) {
        recoverDeletedMedia(msg).then(media => {
          if (media && store.has(msg.key.id)) saved.recoveredMedia = media;
        }).catch(error => {
        saved.mediaRecoveryError = error.message;
          console.warn('[ANTIDELETE] Pre-cache media failed:', error.message);
        });
      }
    }
  }

  // Statuses are not group messages; stop here after storing them.
  if (isStatus) return;

  if (current.antiporn && msg.key.remoteJid?.endsWith('@g.us') && !msg.key.fromMe) {
    await scanAdultImageLink(socket, msg).catch(error => console.warn('[ANTI-PORN] Scan failed:', error.message));
  }

  if (
    current.antilink &&
    msg.key.remoteJid?.endsWith('@g.us') &&
    !msg.key.fromMe &&
    isLink(textOf(msg))
  ) {
    try {
      await socket.sendMessage(msg.key.remoteJid, {
        delete: msg.key
      });
    } catch (error) {
      console.error('Antilink delete failed:', error.message);
    }

    if (current.antilinkAutoKick) {
      try {
        await socket.groupParticipantsUpdate(msg.key.remoteJid, [msg.key.participant].filter(Boolean), 'remove');
      } catch (error) {
        console.error('[ANTILINK] Auto-kick failed:', error.message);
      }
    }

    if (current.antilinkAction === 'warn') {
      const participant = msg.key.participant;

      await socket.sendMessage(msg.key.remoteJid, {
        text: redDragon('ANTILINK', [
          `Links are not allowed: @${String(participant || '').split('@')[0]}`
        ], '© ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs'),
        mentions: participant ? [participant] : []
      });
    }
  }
}

function getRevokedKey(update) {
  return (
    update?.update?.message?.protocolMessage?.key ||
    update?.message?.protocolMessage?.key ||
    update?.messages?.[0]?.message?.protocolMessage?.key ||
    null
  );
}

async function recoverDeletedMedia(msg) {
  const content = unwrap(msg?.message);
  const types = ['imageMessage', 'videoMessage', 'audioMessage', 'documentMessage', 'stickerMessage'];
  const type = types.find(name => content?.[name]);
  if (!type) return null;

  const media = content[type];
  const kind = type.replace(/Message$/, '').toLowerCase();
  const stream = await downloadContentFromMessage(media, kind);
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > 50 * 1024 * 1024) throw new Error('Deleted media exceeds 50 MB recovery limit');
    chunks.push(chunk);
  }
  const buffer = Buffer.concat(chunks);
  const caption = media.caption || '';
  if (kind === 'image') return { image: buffer, caption };
  if (kind === 'video') return { video: buffer, caption };
  if (kind === 'audio') return { audio: buffer, mimetype: media.mimetype || 'audio/ogg; codecs=opus', ptt: Boolean(media.ptt) };
  if (kind === 'sticker') return { sticker: buffer };
  return { document: buffer, mimetype: media.mimetype || 'application/octet-stream', fileName: media.fileName || 'recovered-file', caption };
}

async function onRevocation(socket, update) {
  if (!config().antidelete) return;

  const key = getRevokedKey(update);
  if (!key?.id) return;

  const saved = store.get(key.id);
  if (!saved) return;

  // Delete before sending to prevent duplicate notifications.
  store.delete(key.id);

  const target = ownerJid(socket);
  if (!target) return;

  const sender = String(saved.sender || '');
  const senderNumber = sender.split('@')[0].split(':')[0];
  const deletedText = textOf(saved.msg);

  // Send the original media as media, not merely its caption/text description.
  try {
    const recovered = saved.recoveredMedia || await recoverDeletedMedia(saved.msg);
    if (recovered) {
      await socket.sendMessage(target, recovered);
    }
  } catch (error) {
    console.warn('[ANTIDELETE] Media recovery failed:', error.message);
  }

  await socket.sendMessage(target, {
    text: redDragon(saved.isStatus ? 'STATUS ANTIDELETE' : 'ANTIDELETE', [
      saved.isStatus
        ? `Deleted WhatsApp status from @${senderNumber}`
        : `Deleted message from @${senderNumber}`,
      deletedText || 'Original media/text was recovered above when supported.',
      saved.mediaRecoveryError && !saved.recoveredMedia ? `Media cache note: ${saved.mediaRecoveryError}` : '',
      saved.isStatus ? 'Type: WhatsApp Status' : `Chat: ${saved.from}`
    ], '© ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs'),
    mentions: sender ? [sender] : []
  });
}


async function scanAdultImageLink(socket, msg) {
  const body = textOf(msg);
  const match = body.match(/https?:\/\/\S+/i);
  if (!match) return;
  const imageUrl = match[0].replace(/[),.]+$/, '');
  const apiKey = process.env.PORN_DETECTOR_API_KEY;
  const endpoint = process.env.PORN_DETECTOR_API_URL || 'https://api.alyachan.dev/api/porn-detector';
  if (!apiKey) {
    console.warn('[ANTI-PORN] Enabled but PORN_DETECTOR_API_KEY is not configured.');
    return;
  }
  const head = await axios.head(imageUrl, {
    timeout: 10000,
    maxRedirects: 3,
    validateStatus: status => status >= 200 && status < 400
  });
  const mime = String(head.headers?.['content-type'] || '').toLowerCase();
  if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].some(type => mime.startsWith(type))) return;
  const { data } = await axios.get(endpoint, {
    params: { image: imageUrl, apikey: apiKey },
    timeout: 20000,
    maxRedirects: 3
  });
  if (!(data?.status && data?.data?.isPorn)) return;
  const group = msg.key.remoteJid;
  try {
    await socket.sendMessage(group, { delete: msg.key });
  } catch (error) {
    console.warn('[ANTI-PORN] Message delete failed:', error.message);
  }
  await socket.sendMessage(group, {
    text: redDragon('🚫 ADULT CONTENT BLOCKED', [
      'An image link was detected as adult content and removed.',
      'Please keep this group safe and appropriate.'
    ], '© ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs')
  });
}

module.exports = {
  commands: ['antidelete', 'antilink', 'antiporn'],
  run,
  onMessage,
  onRevocation
};
