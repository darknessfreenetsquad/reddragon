'use strict';

const path = require('path');
const axios = require('axios');
const FormData = require('form-data');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const { redDragon } = require('../lib/response-style');

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const COOLDOWN_MS = 10000;
const lastRun = new Map();

function unwrap(message) {
  let current = message || {};
  for (let i = 0; i < 8; i += 1) {
    const next = current.ephemeralMessage?.message ||
      current.viewOnceMessage?.message ||
      current.viewOnceMessageV2?.message ||
      current.documentWithCaptionMessage?.message ||
      current.editedMessage?.message;
    if (!next) break;
    current = next;
  }
  return current;
}

function getText(message) {
  const content = unwrap(message);
  return content.conversation ||
    content.extendedTextMessage?.text ||
    content.imageMessage?.caption ||
    content.videoMessage?.caption ||
    content.documentMessage?.caption || '';
}

function getContext(message) {
  const content = unwrap(message);
  for (const value of Object.values(content)) {
    if (value?.contextInfo) return value.contextInfo;
  }
  return {};
}

function findDocument(message) {
  return unwrap(message).documentMessage || null;
}

async function downloadDocument(document) {
  const stream = await downloadContentFromMessage(document, 'document');
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > MAX_FILE_BYTES) throw new Error('File exceeds the 8 MB bot upload limit.');
    chunks.push(chunk);
  }
  if (!size) throw new Error('The supplied file is empty.');
  return Buffer.concat(chunks);
}

function safeName(name, fallback) {
  const value = path.basename(String(name || fallback || 'file.js')).replace(/[^a-zA-Z0-9._-]/g, '_');
  return value || fallback || 'file.js';
}

function commandInfo(message) {
  const text = getText(message);
  const match = text.match(/^\s*\.(encryptjava|decryptjava)\b\s*/i);
  return match ? { command: match[1].toLowerCase(), payload: text.slice(match[0].length).trim() } : { command: '', payload: '' };
}

function serviceConfig() {
  const base = String(process.env.REDDRAGON_ENCRYPTION_URL || '').trim().replace(/\/+$/, '');
  const token = String(process.env.REDDRAGON_ENCRYPTION_TOKEN || '').trim();
  if (!base || !token) throw new Error('Panel encryption service is not configured. Set REDDRAGON_ENCRYPTION_URL and REDDRAGON_ENCRYPTION_TOKEN on the bot.');
  return { base, token };
}

function filenameFromResponse(response, fallback) {
  const header = String(response.headers?.['content-disposition'] || '');
  const match = header.match(/filename="?([^";]+)"?/i);
  return safeName(match?.[1], fallback);
}

async function callService(mode, options) {
  const { base, token } = serviceConfig();
  const url = base + '/v1/' + mode;
  const headers = { Authorization: 'Bearer ' + token };
  const config = {
    responseType: 'arraybuffer',
    timeout: 180000,
    maxContentLength: MAX_FILE_BYTES,
    maxBodyLength: MAX_FILE_BYTES,
    validateStatus: status => status >= 200 && status < 300
  };
  let response;
  if (options.githubUrl) {
    response = await axios.post(url, { github_url: options.githubUrl }, {
      ...config, headers: { ...headers, 'Content-Type': 'application/json' }
    });
  } else {
    const form = new FormData();
    form.append('file', options.buffer, {
      filename: safeName(options.filename, 'upload.bin'),
      contentType: options.mime || 'application/octet-stream'
    });
    response = await axios.post(url, form, { ...config, headers: { ...headers, ...form.getHeaders() } });
  }
  return {
    buffer: Buffer.from(response.data),
    filename: filenameFromResponse(response, mode === 'encrypt' ? 'reddragon-encrypted.rdenc' : 'reddragon-decrypted.bin'),
    mime: String(response.headers?.['content-type'] || '').split(';')[0],
    processed: response.headers?.['x-reddragon-processed'],
    unchanged: response.headers?.['x-reddragon-unchanged']
  };
}

function readableError(error) {
  const data = error?.response?.data;
  if (Buffer.isBuffer(data)) {
    try {
      const parsed = JSON.parse(data.toString('utf8'));
      if (parsed.error) return String(parsed.error);
    } catch {}
  }
  return String(error?.message || error || 'Unknown service error').slice(0, 240);
}

module.exports = {
  commands: ['encryptjava', 'decryptjava'],
  async run(ctx) {
    const { socket, from, msg, footer, senderNumber } = ctx;
    const info = commandInfo(msg?.message);
    const mode = info.command;
    if (!mode) return;
    const isDecrypt = mode === 'decryptjava';
    const title = isDecrypt ? 'REDDRAGON DECRYPTION' : 'REDDRAGON ENCRYPTION';
    const reply = lines => socket.sendMessage(from, {
      text: redDragon(title, lines, footer)
    }, { quoted: msg });

    const who = String(senderNumber || msg?.key?.participant || msg?.key?.remoteJid || 'unknown');
    const now = Date.now();
    const previous = lastRun.get(who) || 0;
    if (now - previous < COOLDOWN_MS) {
      return reply(['⏳ Please wait a few seconds before starting another file job.']);
    }
    lastRun.set(who, now);

    try {
      const context = getContext(msg?.message);
      const quoted = context.quotedMessage ? unwrap(context.quotedMessage) : null;
      const document = findDocument(msg?.message) || findDocument(quoted);
      const quotedSource = quoted ? getText(quoted) : '';
      const githubUrl = !isDecrypt ? info.payload.match(/https?:\/\/github\.com\/[^\s]+/i)?.[0]?.replace(/[),.]+$/, '') : null;
      let result;

      if (isDecrypt && !document) {
        return reply([
          '📌 *HOW TO DECRYPT*',
          'Reply to a RedDragon .rdenc file or encrypted ZIP with .decryptjava.',
          'The panel service will restore the original JavaScript files.'
        ]);
      }

      if (!isDecrypt && !document && !githubUrl && !info.payload && !quotedSource) {
        return reply([
          '📌 *HOW TO ENCRYPT*',
          '• Send/reply to a .js, .cjs or .mjs document.',
          '• Send/reply to a ZIP archive. Only JavaScript files are encrypted.',
          '• Or paste JavaScript after .encryptjava.',
          '• Public GitHub repository: .encryptjava https://github.com/owner/repository'
        ]);
      }

      if (document) {
        const filename = safeName(document.fileName, isDecrypt ? 'encrypted.rdenc' : 'javascript.js');
        const isZip = filename.toLowerCase().endsWith('.zip');
        const isEncrypted = filename.toLowerCase().endsWith('.rdenc');
        if (isDecrypt && !isZip && !isEncrypted) {
          return reply(['❌ Decryption accepts RedDragon .rdenc files or encrypted ZIP archives only.']);
        }
        if (!isDecrypt && !isZip && !/\.(?:js|cjs|mjs)$/i.test(filename)) {
          return reply(['❌ Supported inputs: .js, .cjs, .mjs or .zip.']);
        }
        await reply([
          isDecrypt ? '🔓 Decryption job accepted.' : '🔐 Encryption job accepted.',
          '📦 File: ' + filename,
          '⚙️ Processing on the panel encryption service.',
          'Your original upload will not be modified.'
        ]);
        const buffer = await downloadDocument(document);
        result = await callService(isDecrypt ? 'decrypt' : 'encrypt', {
          buffer, filename, mime: document.mimetype
        });
      } else if (githubUrl) {
        await reply([
          '🔐 GitHub encryption job accepted.',
          '🌐 Source: public repository archive.',
          '⚙️ The panel will fetch the repository and encrypt JavaScript files only.'
        ]);
        result = await callService('encrypt', { githubUrl });
      } else {
        const source = (info.payload || quotedSource).replace(/^\x60\x60\x60(?:javascript|js)?\s*\r?\n/i, '').replace(/\r?\n\x60\x60\x60\s*$/, '').trim();
        if (!source) return reply(['❌ No JavaScript source was supplied.']);
        if (Buffer.byteLength(source, 'utf8') > 150 * 1024) return reply(['❌ Pasted JavaScript exceeds 150 KB.']);
        await reply(['🔐 Encryption job accepted.', '⚙️ Sending JavaScript to the panel service.']);
        result = await callService('encrypt', {
          buffer: Buffer.from(source, 'utf8'),
          filename: 'pasted-code.js',
          mime: 'application/javascript'
        });
      }

      const isZipResult = result.mime.includes('zip') || result.filename.toLowerCase().endsWith('.zip');
      const caption = (isDecrypt ? '✅ *REDDRAGON DECRYPTION SUCCESS*' : '✅ *REDDRAGON ENCRYPTION SUCCESS*') +
        '\n🔐 Engine: RSA-OAEP-SHA256 + AES-256-GCM' +
        (result.processed != null ? '\n📄 JavaScript files processed: ' + result.processed : '') +
        (result.unchanged != null ? '\n📁 Other files preserved: ' + result.unchanged : '') +
        '\n🖥️ Processed by: RedDragon panel service' +
        '\n\n' + (isDecrypt ? 'Your original file contents have been restored.' : 'Keep the .rdenc file safe. Decrypt it with any RedDragon bot connected to this same key service.');
      await socket.sendMessage(from, {
        document: result.buffer,
        mimetype: isZipResult ? 'application/zip' : (isDecrypt ? 'application/octet-stream' : 'application/octet-stream'),
        fileName: result.filename,
        caption
      }, { quoted: msg });
    } catch (error) {
      console.error('[REDDRAGON-CRYPT]', error);
      await reply([
        isDecrypt ? '❌ *DECRYPTION FAILED*' : '❌ *ENCRYPTION FAILED*',
        readableError(error),
        'Check the panel service URL, token, file format and persistent key storage.'
      ]);
    } finally {
      const cutoff = Date.now() - 10 * 60 * 1000;
      for (const [key, timestamp] of lastRun) {
        if (timestamp < cutoff) lastRun.delete(key);
      }
    }
  }
};
