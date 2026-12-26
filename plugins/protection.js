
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
      warnings: {},
      blockedWords: [],
      ...JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'))
    };
    cachedMtimeMs = mtimeMs;
  } catch {
    cachedConfig ||= {
      antidelete: false,
      antilink: false,
      antilinkAction: 'delete',
      antilinkAutoKick: false,
      antiporn: false,
      warnings: {},
      blockedWords: []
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


function targetFromContext(ctx) {
  const content = unwrap(ctx.msg?.message);
  const info = content?.extendedTextMessage?.contextInfo ||
    content?.imageMessage?.contextInfo ||
    content?.videoMessage?.contextInfo ||
    content?.documentMessage?.contextInfo || {};
  const mentioned = info.mentionedJid?.[0];
  const quoted = info.participant;
  const raw = mentioned || quoted || ctx.args?.[0];
  if (!raw) return null;
  if (String(raw).includes('@')) return String(raw);
  const digits = String(raw).replace(/\D/g, '');
  return digits.length >= 8 ? digits + '@s.whatsapp.net' : null;
}

function warningKey(group, jid) {
  return group + ':' + jid;
}

function warningCount(current, group, jid) {
  return Number(current.warnings?.[warningKey(group, jid)] || 0);
}

function incrementWarning(current, group, jid) {
  current.warnings ||= {};
  const key = warningKey(group, jid);
  current.warnings[key] = warningCount(current, group, jid) + 1;
  return current.warnings[key];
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


  if (['warn', 'unwarn', 'warnlist', 'warnreset', 'badwordadd'].includes(command)) {
    if (!ctx.isGroup) {
      return socket.sendMessage(from, { text: redDragon('GROUP MODERATION', ['This command only works inside a group.'], footer) }, { quoted: msg });
    }
    if (!isGroupAdmin && !isOwner) {
      return socket.sendMessage(from, { text: redDragon('GROUP MODERATION', ['Only group admins or the bot owner can use this command.'], footer) }, { quoted: msg });
    }

    if (command === 'badwordadd') {
      const word = args.join(' ').trim().toLowerCase();
      if (!word || word.length > 60) {
        return socket.sendMessage(from, { text: redDragon('BLOCKED WORDS', ['Usage: .badwordadd <word or short phrase>', 'Maximum length: 60 characters.'], footer) }, { quoted: msg });
      }
      current.blockedWords ||= [];
      if (current.blockedWords.includes(word)) {
        return socket.sendMessage(from, { text: redDragon('BLOCKED WORDS', ['That word or phrase is already blocked.'], footer) }, { quoted: msg });
      }
      current.blockedWords.push(word);
      save(current);
      return socket.sendMessage(from, { text: redDragon('BLOCKED WORDS', ['Added: ' + word, 'Blocked-word filtering is now active in this group.'], footer) }, { quoted: msg });
    }

    if (command === 'warnlist') {
      const entries = Object.entries(current.warnings || {}).filter(([key, count]) => key.startsWith(from + ':') && Number(count) > 0);
      return socket.sendMessage(from, { text: redDragon('GROUP WARNINGS', entries.length
        ? entries.map(([key, count]) => key.slice(from.length + 1) + ' : ' + count + ' warning(s)')
        : ['No warnings recorded for this group.'], footer) }, { quoted: msg });
    }

    const target = targetFromContext(ctx);
    if (!target || !target.includes('@')) {
      return socket.sendMessage(from, { text: redDragon('GROUP MODERATION', ['Mention a member, reply to their message, or provide their WhatsApp number.'], footer) }, { quoted: msg });
    }
    if (target === socket.user?.id || target === socket.user?.lid) {
      return socket.sendMessage(from, { text: redDragon('GROUP MODERATION', ['The bot account cannot be moderated.'], footer) }, { quoted: msg });
    }

    current.warnings ||= {};
    const key = warningKey(from, target);
    if (command === 'warn') {
      const count = incrementWarning(current, from, target);
      save(current);
      return socket.sendMessage(from, {
        text: redDragon('MEMBER WARNING', ['@' + target.split('@')[0] + ' received a warning.', 'Total warnings: ' + count], footer),
        mentions: [target]
      }, { quoted: msg });
    }
    if (command === 'unwarn') {
      const count = warningCount(current, from, target);
      if (!count) return socket.sendMessage(from, { text: redDragon('MEMBER WARNING', ['That member has no warnings to remove.'], footer) }, { quoted: msg });
      if (count <= 1) delete current.warnings[key];
      else current.warnings[key] = count - 1;
      save(current);
      return socket.sendMessage(from, { text: redDragon('MEMBER WARNING', ['Removed one warning from @' + target.split('@')[0] + '.', 'Remaining warnings: ' + Math.max(0, count - 1)], footer), mentions: [target] }, { quoted: msg });
    }
    if (command === 'warnreset') {
      const count = warningCount(current, from, target);
      delete current.warnings[key];
      save(current);
      return socket.sendMessage(from, { text: redDragon('MEMBER WARNING', ['Reset warnings for @' + target.split('@')[0] + '.', 'Warnings cleared: ' + count], footer), mentions: [target] }, { quoted: msg });
    }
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

  if (!isGroupAdmin && !isOwner) {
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

  // Block configured words/phrases in groups and record a warning.
  if (msg.key.remoteJid?.endsWith('@g.us') && !msg.key.fromMe) {
    const body = textOf(msg).toLowerCase();
    const blocked = (current.blockedWords || []).find(word => {
      const escaped = word.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\  // Statuses are not group messages; stop here after storing them.
  if (isStatus) return;

  if (current.antiporn');
      return new RegExp('(^|[^a-z0-9])' + escaped + '($|[^a-z0-9])', 'i').test(body);
    });
    if (blocked) {
      try { await socket.sendMessage(msg.key.remoteJid, { delete: msg.key }); }
      catch (error) { console.warn('[MODERATION] Blocked-word delete failed:', error.message); }
      const participant = msg.key.participant;
      if (participant) {
        const count = incrementWarning(current, msg.key.remoteJid, participant);
        save(current);
        await socket.sendMessage(msg.key.remoteJid, {
          text: redDragon('BLOCKED WORD', ['A blocked word or phrase was detected and removed.', '@' + participant.split('@')[0] + ' now has ' + count + ' warning(s).'], '© ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs'),
          mentions: [participant]
        });
      }
      return;
    }
  }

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
  // Key-free URL heuristic only. This cannot inspect image pixels or identify
  // adult imagery in a neutral-looking URL; it blocks obvious adult URLs.
  const body = textOf(msg);
  const match = body.match(/https?:\/\/\S+/i);
  if (!match) return;
  const imageUrl = match[0].replace(/[),.]+$/, '');
  let parsed;
  try { parsed = new URL(imageUrl); } catch (_) { return; }
  const adultUrlPattern = /(?:\b(?:porn|porno|xxx|nsfw|sex|nude|nudes|adult|hentai|onlyfans|rule34|xvideos|xnxx|pornhub|redtube|youporn)\b)/i;
  if (!adultUrlPattern.test(parsed.hostname + parsed.pathname + parsed.search)) return;
  const group = msg.key.remoteJid;
  try {
    await socket.sendMessage(group, { delete: msg.key });
  } catch (error) {
    console.warn('[ANTI-PORN] Message delete failed:', error.message);
  }
  await socket.sendMessage(group, {
    text: redDragon('🚫 ADULT LINK BLOCKED', [
      'An obvious adult-content link was detected and removed.',
      'Key-free mode checks URL text only. It does not classify image contents.'
    ], '© ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs')
  });
}

module.exports = {
  commands: ['antidelete', 'antilink', 'antiporn', 'warn', 'unwarn', 'warnlist', 'warnreset', 'badwordadd'],
  run,
  onMessage,
  onRevocation
};
