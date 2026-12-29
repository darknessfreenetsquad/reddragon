'use strict';

const fs = require('fs');
const path = require('path');
const { redDragon } = require('../lib/response-style');

const DATA_DIRECTORY = path.join(process.cwd(), 'database');
const GLOBAL_CONTENT_FILE = path.join(DATA_DIRECTORY, 'globalContent.json');
const LOCAL_CONTENT_FILE = path.join(DATA_DIRECTORY, 'localContent.json');
const MAX_DATA_FILE_BYTES = 5 * 1024 * 1024;
const ITEMS_PER_PAGE = 30;
const MAX_FIELD_LENGTH = 240;
const GLOBAL_COMMANDS = new Set(['listasglobal', 'globalcmd', 'cmdlist', 'cmdglobal']);

function readContentFile(filePath) {
  try {
    const stats = fs.statSync(filePath);
    if (!stats.isFile() || stats.size > MAX_DATA_FILE_BYTES) {
      console.warn(`[SAVED CONTENT] Skipping invalid or oversized data file: ${path.basename(filePath)}`);
      return {};
    }
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.warn(`[SAVED CONTENT] Could not read ${path.basename(filePath)}:`, error.message);
    }
    return {};
  }
}

function safeField(value, fallback = '') {
  return String(value == null ? fallback : value)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[`*_~]/g, '')
    .slice(0, MAX_FIELD_LENGTH);
}

function savedEntries(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
  return Object.entries(value).filter(([, item]) => item && typeof item === 'object' && !Array.isArray(item));
}

function formatEntries(entries, page) {
  const start = (page - 1) * ITEMS_PER_PAGE;
  const pageEntries = entries.slice(start, start + ITEMS_PER_PAGE);
  if (!pageEntries.length) return ['No saved multimedia content was found on this page.'];

  const lines = [];
  for (const [index, [keyword, item]] of pageEntries.entries()) {
    const type = safeField(item.type, 'unknown');
    const caption = safeField(item.caption);
    lines.push(`${start + index + 1}. ${safeField(keyword, '(unnamed)')} — ${type}`);
    if (caption) lines.push(`   Caption: ${caption}`);
  }
  return lines;
}

module.exports = {
  commands: ['listcmd', 'cmdlist', 'listas', 'listasglobal', 'globalcmd', 'cmdglobal'],
  async run(ctx) {
    const { socket, from, msg, args, command, prefix, footer } = ctx;
    const input = Array.isArray(args) ? args.map(value => String(value)).join(' ').trim() : String(args || '').trim();
    const isGlobal = GLOBAL_COMMANDS.has(String(command || '').toLowerCase());

    if (/^get(?:\s|$)/i.test(input)) {
      await socket.sendMessage(from, {
        text: redDragon('SAVED CONTENT', [
          'Sticker-command retrieval is unavailable: this bot has no compatible sticker-assignment registry.',
          `Use ${prefix || '.'}${command || 'listcmd'} to browse saved multimedia instead.`
        ], footer)
      }, { quoted: msg });
      return;
    }

    let page = 1;
    if (input) {
      const pageNumber = Number.parseInt(input, 10);
      if (Number.isInteger(pageNumber) && pageNumber > 0) page = Math.min(pageNumber, 1000000);
    }

    const globalContent = readContentFile(GLOBAL_CONTENT_FILE);
    const localContent = readContentFile(LOCAL_CONTENT_FILE);
    const chatContent = localContent[from]?.savedContent;
    const entries = isGlobal ? savedEntries(globalContent) : savedEntries(chatContent);
    const pageCount = Math.ceil(entries.length / ITEMS_PER_PAGE);
    const title = isGlobal ? 'GLOBAL SAVED MULTIMEDIA' : 'LOCAL SAVED MULTIMEDIA';
    const lines = formatEntries(entries, page);

    if (pageCount > 0) {
      lines.push('', `Page ${page} of ${pageCount}.`, `Use ${prefix || '.'}${command || 'listcmd'} <page> to browse.`);
    } else if (isGlobal) {
      lines.push('Global content is read-only and shared across chats.');
    }
    lines.push('', 'Use a saved keyword in the chat to replay its content if a compatible content handler is installed.');

    await socket.sendMessage(from, {
      text: redDragon(title, lines, footer)
    }, { quoted: msg });
  }
};
