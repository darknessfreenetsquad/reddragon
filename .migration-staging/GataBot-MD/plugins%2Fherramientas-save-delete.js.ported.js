'use strict';

const fs = require('fs');
const path = require('path');
const { redDragon } = require('../../lib/response-style');

const globalContentFile = path.join(process.cwd(), 'database', 'globalContent.json');
const localContentFile = path.join(process.cwd(), 'database', 'localContent.json');

function loadJson(file) {
  try {
    if (!fs.existsSync(file)) return {};
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  } catch (error) {
    console.error(`Could not read ${path.basename(file)}: ${error.message}`);
    return {};
  }
}

function saveJson(file, data) {
  try {
    fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
    return true;
  } catch (error) {
    console.error(`Could not save ${path.basename(file)}: ${error.message}`);
    return false;
  }
}

function getStickerStore(ctx) {
  const candidates = [
    ctx.config?.data?.sticker,
    ctx.config?.stickerCommands,
    global.db?.data?.sticker
  ];
  return candidates.find((value) => value && typeof value === 'object' && !Array.isArray(value)) || null;
}

function getQuotedFileHash(msg) {
  const normalized = msg?.quoted?.fileSha256;
  if (normalized) return normalized;

  const contextInfo = msg?.message?.extendedTextMessage?.contextInfo;
  const quoted = contextInfo?.quotedMessage;
  const media = quoted?.stickerMessage || quoted?.imageMessage;
  return media?.fileSha256 || null;
}

function hashToKey(hash) {
  if (!hash) return null;
  if (Buffer.isBuffer(hash) || hash instanceof Uint8Array) return Buffer.from(hash).toString('base64');
  if (typeof hash === 'string') return hash;
  return null;
}

function getSender(ctx) {
  return ctx.sender || ctx.msg?.key?.participant || ctx.msg?.key?.remoteJid || ctx.msg?.participant || ctx.msg?.sender;
}

function isGroupAdmin(ctx) {
  if (ctx.isGroupAdmin) return true;
  const sender = getSender(ctx);
  const participants = ctx.groupMetadata?.participants || [];
  const participant = participants.find((entry) => entry.id === sender || entry.jid === sender);
  return Boolean(participant?.admin || participant?.isAdmin || participant?.isSuperAdmin);
}

async function reply(ctx, lines, title = 'DELETE SAVED ITEM') {
  const { socket, from, msg, footer } = ctx;
  await socket.sendMessage(from, {
    text: redDragon(title, lines, footer)
  }, { quoted: msg });
}

module.exports = {
  commands: ['delsave', 'delcmd'],
  async run(ctx) {
    const { args = [], isOwner = false, isGroup = false } = ctx;
    const keyword = args.join(' ').trim().toLowerCase();
    const admin = isGroup && isGroupAdmin(ctx);
    const localContent = loadJson(localContentFile);
    const localChat = localContent[ctx.from] || {};
    const savedContent = localChat.savedContent && typeof localChat.savedContent === 'object'
      ? localChat.savedContent
      : {};

    if (keyword) {
      const localEntry = savedContent[keyword];
      if (localEntry) {
        const sender = getSender(ctx);
        if (sender !== localEntry.creator && !admin && !isOwner) {
          await reply(ctx, ['You can delete only items you saved, unless you are a group admin or the bot owner.'], 'PERMISSION DENIED');
          return;
        }
        delete savedContent[keyword];
        if (Object.keys(savedContent).length) localChat.savedContent = savedContent;
        else delete localChat.savedContent;
        if (Object.keys(localChat).length) localContent[ctx.from] = localChat;
        else delete localContent[ctx.from];
        if (!saveJson(localContentFile, localContent)) {
          await reply(ctx, ['The saved item could not be removed because the database file could not be written.'], 'DELETE FAILED');
          return;
        }
        await reply(ctx, [`Removed the saved item “${keyword}”.`]);
        return;
      }

      if (isOwner) {
        const globalContent = loadJson(globalContentFile);
        if (Object.prototype.hasOwnProperty.call(globalContent, keyword)) {
          delete globalContent[keyword];
          if (!saveJson(globalContentFile, globalContent)) {
            await reply(ctx, ['The global item could not be removed because the database file could not be written.'], 'DELETE FAILED');
            return;
          }
          await reply(ctx, [`Removed the global saved item “${keyword}”.`]);
          return;
        }
      }

      const stickerStore = getStickerStore(ctx);
      if (stickerStore) {
        const entry = Object.entries(stickerStore).find(([, value]) => value?.text === keyword);
        if (entry) {
          const [hash, commandData] = entry;
          const sender = getSender(ctx);
          const creator = commandData.creator;
          const isLocal = commandData.chat === ctx.from;

          if (!isOwner && (!isLocal || (sender !== creator && !admin))) {
            await reply(ctx, ['Only the command creator, a group admin for this chat, or the bot owner can remove this command.'], 'PERMISSION DENIED');
            return;
          }
          if (!isOwner && commandData.locked && sender !== creator) {
            await reply(ctx, ['This command is locked; only its creator can remove it.'], 'PERMISSION DENIED');
            return;
          }

          delete stickerStore[hash];
          await reply(ctx, [`Removed the sticker command “${keyword}”.`]);
          return;
        }
      }

      await reply(ctx, [`No saved item or command named “${keyword}” was found.`], 'NOT FOUND');
      return;
    }

    const hash = hashToKey(getQuotedFileHash(ctx.msg));
    const stickerStore = getStickerStore(ctx);
    const commandData = hash && stickerStore ? stickerStore[hash] : null;
    if (!commandData) {
      await reply(ctx, ['Provide a saved keyword, or reply to a sticker or image that has a saved command. Use the list-command feature to view available entries.'], 'HOW TO USE');
      return;
    }

    const sender = getSender(ctx);
    const creator = commandData.creator;
    const isLocal = commandData.chat === ctx.from;
    if (!isOwner && (!isLocal || (sender !== creator && !admin))) {
      await reply(ctx, ['Only the command creator, a group admin for this chat, or the bot owner can remove this command.'], 'PERMISSION DENIED');
      return;
    }
    if (!isOwner && commandData.locked && sender !== creator) {
      await reply(ctx, ['This command is locked; only its creator can remove it.'], 'PERMISSION DENIED');
      return;
    }

    delete stickerStore[hash];
    await reply(ctx, ['Removed the sticker command linked to the quoted media.']);
  }
};
