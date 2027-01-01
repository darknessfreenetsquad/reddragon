'use strict';

const path = require('path');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const { obfuscateJs, PRESETS } = require('vexil-obf');
const { redDragon } = require('../lib/response-style');

const MAX_SOURCE_BYTES = 150 * 1024;
const MAX_OUTPUT_BYTES = 8 * 1024 * 1024;
const COOLDOWN_MS = 15000;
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
    content.documentMessage?.caption ||
    '';
}

function getContext(message) {
  const content = unwrap(message);
  for (const value of Object.values(content)) {
    if (value?.contextInfo) return value.contextInfo;
  }
  return {};
}

function findDocument(message) {
  const content = unwrap(message);
  if (content.documentMessage) return content.documentMessage;
  return null;
}

function isJavaScriptDocument(document) {
  const name = String(document?.fileName || '').toLowerCase();
  const mime = String(document?.mimetype || '').toLowerCase().split(';')[0].trim();
  return /\.(?:js|cjs|mjs)$/.test(name) ||
    ['application/javascript', 'text/javascript', 'application/x-javascript', 'text/ecmascript'].includes(mime);
}

async function streamToBuffer(stream, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > limit) throw new Error('JavaScript source exceeds the 150 KB limit.');
    chunks.push(chunk);
  }
  const buffer = Buffer.concat(chunks);
  if (!buffer.length) throw new Error('The supplied file is empty.');
  return buffer;
}

async function downloadDocument(document) {
  const stream = await downloadContentFromMessage(document, 'document');
  return streamToBuffer(stream, MAX_SOURCE_BYTES);
}

function cleanSource(value) {
  return String(value || '').trim()
    .replace(/^```(?:javascript|js)?\s*\r?\n/i, '')
    .replace(/\r?\n```\s*$/, '')
    .trim();
}

function extractPastedSource(message) {
  const text = getText(message);
  if (!text) return '';
  const command = text.match(/^\s*\.encryptjava\b(?:\s+max\b)?\s*/i);
  return cleanSource(command ? text.slice(command[0].length) : '');
}

function safeFileName(name) {
  const base = path.basename(String(name || 'pasted-code.js')).replace(/[^a-zA-Z0-9._-]/g, '_');
  const stem = base.replace(/\.(?:js|cjs|mjs)$/i, '') || 'javascript';
  return stem + '.encrypted.js';
}

module.exports = {
  commands: ['encryptjava'],
  async run(ctx) {
    const { socket, from, msg, footer, senderNumber } = ctx;
    const reply = lines => socket.sendMessage(from, {
      text: redDragon('ENCRYPT JAVA', lines, footer)
    }, { quoted: msg });

    const who = String(senderNumber || msg?.key?.participant || msg?.key?.remoteJid || 'unknown');
    const now = Date.now();
    const previous = lastRun.get(who) || 0;
    if (now - previous < COOLDOWN_MS) {
      return reply(['Please wait a few seconds before encrypting another file.']);
    }
    lastRun.set(who, now);

    try {
      const context = getContext(msg?.message);
      const quoted = context.quotedMessage ? unwrap(context.quotedMessage) : null;
      let source = '';
      let outputName = 'pasted-code.encrypted.js';

      const directDocument = findDocument(msg?.message);
      const quotedDocument = findDocument(quoted);
      const document = directDocument || quotedDocument;

      if (document) {
        if (!isJavaScriptDocument(document)) {
          return reply(['Please attach or reply to a .js, .cjs or .mjs file.']);
        }
        const buffer = await downloadDocument(document);
        source = buffer.toString('utf8');
        outputName = safeFileName(document.fileName);
      } else {
        source = extractPastedSource(msg?.message);
        if (!source && quoted) source = cleanSource(getText(quoted));
        if (!source) {
          return reply([
            'Paste JavaScript below the command:',
            '.encryptjava',
            'const hello = () => console.log("RedDragon");',
            '',
            'Or reply to a JavaScript text message or .js file with .encryptjava.'
          ]);
        }
      }

      const sourceBytes = Buffer.byteLength(source, 'utf8');
      if (!sourceBytes) return reply(['The JavaScript source is empty.']);
      if (sourceBytes > MAX_SOURCE_BYTES) {
        return reply(['Source is too large. Maximum size is 150 KB.']);
      }

      await socket.sendMessage(from, {
        text: redDragon('ENCRYPT JAVA', [
          'Processing JavaScript with VEXIL obfuscation...',
          'Your original message or file will not be changed.'
        ], footer)
      }, { quoted: msg });

      const preset = PRESETS?.max;
      if (!preset) throw new Error('The installed VEXIL package does not expose PRESETS.max.');
      const result = await obfuscateJs(source, preset);
      const output = typeof result?.code === 'string' ? result.code : '';
      if (!output.trim()) throw new Error('VEXIL returned an empty output.');
      const outputBuffer = Buffer.from(output, 'utf8');
      if (outputBuffer.length > MAX_OUTPUT_BYTES) {
        throw new Error('Protected output is larger than the 8 MB delivery limit.');
      }

      await socket.sendMessage(from, {
        document: outputBuffer,
        mimetype: 'application/javascript',
        fileName: outputName,
        caption: '🔐 *REDDRAGON ENCRYPT JAVA*\nPreset: VEXIL MAX\nSource: ' +
          (sourceBytes / 1024).toFixed(1) + ' KB\nOutput: ' +
          (outputBuffer.length / 1024).toFixed(1) + ' KB\n\nTest the protected file in its target Node.js/browser environment before using it.'
      }, { quoted: msg });
    } catch (error) {
      console.error('[ENCRYPTJAVA] Obfuscation failed:', error);
      await reply([
        'Could not obfuscate this JavaScript.',
        String(error?.message || error).slice(0, 240),
        'Try a smaller, plain JavaScript file or remove unsupported syntax.'
      ]);
    } finally {
      const cutoff = Date.now() - 10 * 60 * 1000;
      for (const [key, timestamp] of lastRun) {
        if (timestamp < cutoff) lastRun.delete(key);
      }
    }
  }
};
