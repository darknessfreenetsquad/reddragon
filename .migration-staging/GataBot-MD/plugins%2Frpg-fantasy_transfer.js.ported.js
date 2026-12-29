'use strict';

const fs = require('fs');
const path = require('path');
const responseStylePath = fs.existsSync(path.join(__dirname, '../lib/response-style.js'))
  ? '../lib/response-style'
  : '../../lib/response-style';
const { redDragon } = require(responseStylePath);

const FANTASY_DB_PATH = path.join(process.cwd(), 'fantasy.json');
const COMMANDS = ['fantasytransfer', 'fytransfer', 'fyentregar', 'fytr'];
const pendingTransfers = new Map();
const CONFIRMATION_TTL_MS = 5 * 60 * 1000;

function contextInfo(msg) {
  const message = msg?.message || {};
  return message.extendedTextMessage?.contextInfo ||
    message.imageMessage?.contextInfo ||
    message.videoMessage?.contextInfo ||
    message.documentMessage?.contextInfo ||
    message.buttonsResponseMessage?.contextInfo || {};
}

function senderJid(msg) {
  return msg?.key?.participant || msg?.key?.remoteJid || '';
}

function cleanJid(value) {
  const jid = String(value || '').trim();
  if (/^\d{5,}@(s\.whatsapp\.net|lid)$/.test(jid)) return jid;
  const digits = jid.replace(/[^\d]/g, '');
  return digits.length >= 5 ? `${digits}@s.whatsapp.net` : '';
}

function loadDatabase() {
  if (!fs.existsSync(FANTASY_DB_PATH)) return null;
  const parsed = JSON.parse(fs.readFileSync(FANTASY_DB_PATH, 'utf8'));
  if (!Array.isArray(parsed)) throw new Error('The fantasy inventory database has an unexpected format.');
  return parsed;
}

function userIndex(database, jid) {
  return database.findIndex((entry) => entry && Object.prototype.hasOwnProperty.call(entry, jid));
}

function transferKey(chat, sender) {
  return `${chat}\u0000${sender}`;
}

function splitTargetAndCharacter(raw, msg) {
  const text = String(raw || '').trim();
  const info = contextInfo(msg);
  const mention = Array.isArray(info.mentionedJid) ? info.mentionedJid.map(cleanJid).find(Boolean) : '';
  const quotedUser = cleanJid(info.participant || info.quotedParticipant);

  if (quotedUser) {
    return { recipient: quotedUser, character: text.replace(/^@\d+\s*/, '').trim() };
  }

  if (mention) {
    const character = text.replace(/@\d{5,}/g, '').replace(/^\s*[|,&/\\]+\s*/, '').trim();
    return { recipient: mention, character };
  }

  const parts = text.split(/[|,&/\\]+/).map((part) => part.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const left = cleanJid(parts[0]);
    const right = cleanJid(parts[1]);
    if (left) return { recipient: left, character: parts.slice(1).join(' ').trim() };
    if (right) return { recipient: right, character: parts[0] };
  }

  const inlineMention = text.match(/@([\d]{5,})\s+(.+)$/);
  if (inlineMention) return { recipient: cleanJid(inlineMention[1]), character: inlineMention[2].trim() };
  return null;
}

async function sendText(socket, from, msg, title, lines, footer, mentions) {
  const payload = { text: redDragon(title, lines, footer) };
  if (mentions?.length) payload.mentions = mentions;
  await socket.sendMessage(from, payload, { quoted: msg });
}

function changeCounter(record, key, delta, minimum = 0) {
  if (!Array.isArray(record) || !record[0] || typeof record[0] !== 'object') return;
  const current = Number(record[0][key]);
  record[0][key] = Math.max(minimum, (Number.isFinite(current) ? current : 0) + delta);
}

module.exports = {
  commands: COMMANDS,
  async run(ctx) {
    const { socket, from, msg, args, prefix, footer } = ctx;
    const requester = senderJid(msg);
    const raw = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
    const info = contextInfo(msg);
    const quotedId = info.stanzaId || '';
    const reply = (title, lines, mentions) => sendText(socket, from, msg, title, lines, footer, mentions);

    if (!requester) {
      await reply('CHARACTER TRANSFER', ['Could not identify the account that sent this command.']);
      return;
    }

    const confirmation = raw.match(/^(?:confirm\s+)?(yes|no|si|👍|👎)$/i);
    if (confirmation) {
      const key = transferKey(from, requester);
      const pending = pendingTransfers.get(key);
      const decision = confirmation[1].toLowerCase();
      if (!pending || Date.now() > pending.expiresAt || !quotedId || quotedId !== pending.messageId) {
        await reply('CHARACTER TRANSFER', ['No active transfer matches this reply. Start a new transfer and reply to its confirmation with `.fytransfer yes` or `.fytransfer no`.']);
        return;
      }
      pendingTransfers.delete(key);
      if (decision === 'no' || decision === '👎') {
        await reply('TRANSFER CANCELLED', [`The transfer of “${pending.character}” was cancelled.`]);
        return;
      }

      let database;
      try {
        database = loadDatabase();
      } catch (error) {
        await reply('TRANSFER FAILED', [error.message || 'The fantasy inventory database could not be read.']);
        return;
      }
      if (!database) {
        await reply('TRANSFER FAILED', ['The fantasy inventory database is missing.']);
        return;
      }

      const senderIdx = userIndex(database, requester);
      const recipientIdx = userIndex(database, pending.recipient);
      const senderEntry = senderIdx >= 0 ? database[senderIdx][requester] : null;
      const recipientEntry = recipientIdx >= 0 ? database[recipientIdx][pending.recipient] : null;
      if (!senderEntry || !Array.isArray(senderEntry.fantasy) || !recipientEntry) {
        await reply('TRANSFER FAILED', ['The sender or recipient inventory is no longer available. Both users must have purchased at least one character.'], [pending.recipient]);
        return;
      }
      if (!Array.isArray(recipientEntry.fantasy)) recipientEntry.fantasy = [];

      const characterIdx = senderEntry.fantasy.findIndex((item) => item && (item.name === pending.lookup || item.id === pending.lookup));
      if (characterIdx < 0) {
        await reply('TRANSFER FAILED', [`You no longer own “${pending.character}”.`]);
        return;
      }

      const [character] = senderEntry.fantasy.splice(characterIdx, 1);
      recipientEntry.fantasy.push(character);
      changeCounter(senderEntry.record, 'total_character_transfer', 1);
      changeCounter(senderEntry.record, 'total_purchased', -1);
      changeCounter(recipientEntry.record, 'total_purchased', 1);

      try {
        const tempPath = `${FANTASY_DB_PATH}.${process.pid}.tmp`;
        fs.writeFileSync(tempPath, JSON.stringify(database, null, 2), 'utf8');
        fs.renameSync(tempPath, FANTASY_DB_PATH);
      } catch (error) {
        await reply('TRANSFER FAILED', ['The updated inventory could not be saved; no success message was sent.']);
        return;
      }

      await reply('TRANSFER COMPLETE', [`“${character.name || pending.character}” now belongs to @${pending.recipient.split('@')[0]}.`, 'Use your fantasy ranking command to review rankings.'], [pending.recipient]);
      return;
    }

    let database;
    try {
      database = loadDatabase();
    } catch (error) {
      await reply('CHARACTER TRANSFER', [error.message || 'The fantasy inventory database could not be read.']);
      return;
    }
    if (!database) {
      await reply('CHARACTER TRANSFER', [`Buy at least one character first with ${prefix || '.'}fantasy or ${prefix || '.'}fy.`]);
      return;
    }

    const target = splitTargetAndCharacter(raw, msg);
    if (!target || !target.recipient || !target.character) {
      await reply('CHARACTER TRANSFER', [
        'Transfer syntax: reply to a user and enter the character name or code, or provide a user and character separated by `|`.',
        `Example: ${prefix || '.'}fytransfer 27812345678 | Character Name`,
        'You can also mention the recipient: mention them, then add the character name.'
      ]);
      return;
    }
    if (target.recipient === requester) {
      await reply('CHARACTER TRANSFER', ['You cannot transfer a character to yourself.']);
      return;
    }

    const senderIdx = userIndex(database, requester);
    if (senderIdx < 0) {
      await reply('CHARACTER TRANSFER', [`Buy at least one character first with ${prefix || '.'}fantasy or ${prefix || '.'}fy.`]);
      return;
    }
    const recipientIdx = userIndex(database, target.recipient);
    if (recipientIdx < 0) {
      await reply('RECIPIENT NOT ELIGIBLE', [`@${target.recipient.split('@')[0]} must buy at least one character before receiving transfers.`], [target.recipient]);
      return;
    }

    const senderEntry = database[senderIdx][requester];
    if (!senderEntry || !Array.isArray(senderEntry.fantasy)) {
      await reply('CHARACTER TRANSFER', ['Your character inventory is unavailable.']);
      return;
    }
    const character = senderEntry.fantasy.find((item) => item && (item.name === target.character || item.id === target.character));
    if (!character) {
      await reply('CHARACTER NOT FOUND', [`You do not own “${target.character}”, or its name/code does not match.`, `View your characters with ${prefix || '.'}fantasymy or ${prefix || '.'}fymy.`]);
      return;
    }

    const prompt = await socket.sendMessage(from, {
      text: redDragon('CONFIRM CHARACTER TRANSFER', [
        `Character: “${character.name || target.character}”`,
        `Recipient: @${target.recipient.split('@')[0]}`,
        'The character and its markers will move to the recipient. Your purchase is not refunded, and the character rating is unchanged.',
        'To proceed, reply to this message with `.fytransfer yes`. To cancel, reply with `.fytransfer no`.',
        'This confirmation expires in five minutes.'
      ], footer),
      mentions: [target.recipient]
    }, { quoted: msg });

    if (!prompt?.key?.id) {
      await reply('TRANSFER NOT STARTED', ['Could not create a reply-bound confirmation. Please try again.']);
      return;
    }
    pendingTransfers.set(transferKey(from, requester), {
      messageId: prompt.key.id,
      recipient: target.recipient,
      character: character.name || target.character,
      lookup: target.character,
      expiresAt: Date.now() + CONFIRMATION_TTL_MS
    });
  }
};
