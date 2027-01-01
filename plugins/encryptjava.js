'use strict';

const path = require('path');
const { PassThrough } = require('stream');
const axios = require('axios');
const yauzl = require('yauzl');
const yazl = require('yazl');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const { obfuscateJs, PRESETS } = require('vexil-obf');
const { redDragon } = require('../lib/response-style');

const MAX_SOURCE_BYTES = 150 * 1024;
const MAX_OUTPUT_BYTES = 8 * 1024 * 1024;
const MAX_ARCHIVE_BYTES = 8 * 1024 * 1024;
const MAX_ARCHIVE_EXPANDED = 25 * 1024 * 1024;
const MAX_JS_TOTAL = 2 * 1024 * 1024;
const MAX_ENTRIES = 300;
const COOLDOWN_MS = 15000;
const lastRun = new Map();
const JS_MIME = [
  'application/javascript', 'text/javascript',
  'application/x-javascript', 'text/ecmascript'
];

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
  return unwrap(message).documentMessage || null;
}

function isJavaScriptDocument(document) {
  const name = String(document?.fileName || '').toLowerCase();
  const mime = String(document?.mimetype || '').toLowerCase().split(';')[0].trim();
  return /\.(?:js|cjs|mjs)$/.test(name) || JS_MIME.includes(mime);
}

function isZipDocument(document) {
  const name = String(document?.fileName || '').toLowerCase();
  const mime = String(document?.mimetype || '').toLowerCase().split(';')[0].trim();
  return name.endsWith('.zip') || ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'].includes(mime) && name.endsWith('.zip');
}

async function streamToBuffer(stream, limit, label) {
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > limit) throw new Error(label + ' exceeds the ' + Math.round(limit / 1024 / 1024) + ' MB limit.');
    chunks.push(chunk);
  }
  const buffer = Buffer.concat(chunks);
  if (!buffer.length) throw new Error('The supplied file is empty.');
  return buffer;
}

async function downloadDocument(document, limit) {
  const stream = await downloadContentFromMessage(document, 'document');
  return streamToBuffer(stream, limit, 'Uploaded file');
}

function cleanSource(value) {
  return String(value || '').trim()
    .replace(/^\x60\x60\x60(?:javascript|js)?\s*\r?\n/i, '')
    .replace(/\r?\n\x60\x60\x60\s*$/, '')
    .trim();
}

function extractCommandPayload(message) {
  const text = getText(message);
  const match = text.match(/^\s*\.encryptjava\b(?:\s+max\b)?\s*/i);
  return match ? text.slice(match[0].length).trim() : '';
}

function safeFileName(name, fallback) {
  const base = path.basename(String(name || fallback || 'javascript.js')).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base || fallback || 'javascript.js';
}

function githubArchiveUrl(input) {
  let parsed;
  try { parsed = new URL(input); } catch { return null; }
  if (!['github.com', 'www.github.com'].includes(parsed.hostname.toLowerCase()) || parsed.username || parsed.password) return null;
  const parts = parsed.pathname.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, '');
  if (!/^[A-Za-z0-9_.-]{1,100}$/.test(owner) || !/^[A-Za-z0-9_.-]{1,100}$/.test(repo)) return null;
  let ref = '';
  if (parts[2] === 'tree' && parts.length > 3) ref = parts.slice(3).join('/');
  const suffix = ref ? '/' + ref.split('/').map(encodeURIComponent).join('/') : '';
  return 'https://api.github.com/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo) + '/zipball' + suffix;
}

async function downloadGithubRepo(input) {
  const url = githubArchiveUrl(input);
  if (!url) throw new Error('Use a public GitHub repository URL, optionally ending in /tree/branch-name.');
  const response = await axios.get(url, {
    responseType: 'arraybuffer',
    timeout: 30000,
    maxContentLength: MAX_ARCHIVE_BYTES,
    maxBodyLength: MAX_ARCHIVE_BYTES,
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'RedDragon-EncryptJava'
    }
  });
  const buffer = Buffer.from(response.data);
  if (!buffer.length || buffer.length > MAX_ARCHIVE_BYTES) throw new Error('GitHub archive is empty or exceeds the 8 MB download limit.');
  return buffer;
}

function safeZipPath(rawName) {
  if (typeof rawName !== 'string' || !rawName || rawName.includes('\0')) throw new Error('ZIP contains an invalid file path.');
  const normalized = rawName.replace(/\\/g, '/');
  if (normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized)) throw new Error('ZIP contains an absolute file path.');
  const parts = normalized.split('/');
  if (parts.some(part => part === '..')) throw new Error('ZIP contains a path-traversal entry.');
  const clean = parts.filter(part => part && part !== '.').join('/');
  if (!clean) throw new Error('ZIP contains an empty file path.');
  return clean + (normalized.endsWith('/') ? '/' : '');
}

function readZipEntry(zip, entry, limit) {
  return new Promise((resolve, reject) => {
    zip.openReadStream(entry, (error, stream) => {
      if (error) return reject(error);
      const chunks = [];
      let size = 0;
      stream.on('data', chunk => {
        size += chunk.length;
        if (size > limit) {
          stream.destroy(new Error('ZIP entry exceeds its permitted size.'));
          return;
        }
        chunks.push(chunk);
      });
      stream.on('error', reject);
      stream.on('end', () => resolve(Buffer.concat(chunks)));
    });
  });
}

async function obfuscateJavaScript(source) {
  const preset = PRESETS?.max;
  if (!preset) throw new Error('The installed VEXIL package does not expose PRESETS.max.');
  const result = await obfuscateJs(source, preset);
  const output = typeof result?.code === 'string' ? result.code : '';
  if (!output.trim()) throw new Error('VEXIL returned an empty output.');
  return Buffer.from(output, 'utf8');
}

async function encryptZip(inputBuffer) {
  if (inputBuffer.length > MAX_ARCHIVE_BYTES) throw new Error('ZIP archive exceeds the 8 MB limit.');
  const zip = await new Promise((resolve, reject) => {
    yauzl.fromBuffer(inputBuffer, {
      lazyEntries: true,
      decodeStrings: true,
      validateEntrySizes: true,
      strictFileNames: true
    }, (error, archive) => error ? reject(error) : resolve(archive));
  });

  const outputZip = new yazl.ZipFile();
  const outputChunks = [];
  let outputSize = 0;
  const outputPromise = new Promise((resolve, reject) => {
    outputZip.outputStream.on('data', chunk => {
      outputSize += chunk.length;
      if (outputSize > MAX_OUTPUT_BYTES) {
        outputZip.outputStream.destroy(new Error('Encrypted ZIP exceeds the 8 MB output limit.'));
        return;
      }
      outputChunks.push(chunk);
    });
    outputZip.outputStream.on('error', reject);
    outputZip.outputStream.on('end', () => resolve(Buffer.concat(outputChunks)));
  });

  const seen = new Set();
  const stats = { processed: 0, unchanged: 0, entries: 0, jsBytes: 0, expanded: 0 };
  const processEntries = new Promise((resolve, reject) => {
    const fail = error => {
      try { zip.close(); } catch {}
      reject(error);
    };
    const next = async () => {
      zip.readEntry();
    };
    zip.on('error', fail);
    zip.on('end', () => {
      outputZip.end();
      resolve();
    });
    zip.on('entry', async entry => {
      try {
        stats.entries += 1;
        if (stats.entries > MAX_ENTRIES) throw new Error('ZIP contains more than 300 entries.');
        const name = safeZipPath(entry.fileName);
        if (seen.has(name)) throw new Error('ZIP contains duplicate paths.');
        seen.add(name);
        const unixMode = (entry.externalFileAttributes >>> 16) & 0xF000;
        if (unixMode === 0xA000) throw new Error('ZIP symlink entries are not supported.');
        if (name.endsWith('/')) {
          outputZip.addEmptyDirectory(name);
          await next();
          return;
        }
        const declaredSize = Number(entry.uncompressedSize || 0);
        stats.expanded += declaredSize;
        if (stats.expanded > MAX_ARCHIVE_EXPANDED) throw new Error('ZIP expands beyond the 25 MB safety limit.');
        const isJs = /\.(?:js|cjs|mjs)$/i.test(name);
        if (isJs && declaredSize > MAX_SOURCE_BYTES) throw new Error('A JavaScript file in the ZIP exceeds the 150 KB per-file limit: ' + name);
        const remaining = Math.max(0, MAX_ARCHIVE_EXPANDED - (stats.expanded - declaredSize));
        const fileBuffer = await readZipEntry(zip, entry, Math.min(remaining, Math.max(declaredSize, 1)));
        if (fileBuffer.length !== declaredSize) throw new Error('ZIP entry size did not match its directory record.');
        let finalBuffer = fileBuffer;
        if (isJs) {
          stats.jsBytes += fileBuffer.length;
          if (stats.jsBytes > MAX_JS_TOTAL) throw new Error('JavaScript files exceed the 2 MB combined limit.');
          finalBuffer = await obfuscateJavaScript(fileBuffer.toString('utf8'));
          stats.processed += 1;
        } else {
          stats.unchanged += 1;
        }
        outputZip.addBuffer(finalBuffer, name);
        await next();
      } catch (error) {
        fail(error);
      }
    });
    zip.readEntry();
  });

  try {
    await processEntries;
    const output = await outputPromise;
    if (!stats.entries) throw new Error('ZIP archive contains no files.');
    return { buffer: output, stats };
  } catch (error) {
    try { zip.close(); } catch {}
    try { outputZip.outputStream.destroy(); } catch {}
    throw error;
  }
}

module.exports = {
  commands: ['encryptjava'],
  async run(ctx) {
    const { socket, from, msg, footer, senderNumber } = ctx;
    const reply = lines => socket.sendMessage(from, {
      text: redDragon('REDDRAGON ENCRYPTION', lines, footer)
    }, { quoted: msg });

    const who = String(senderNumber || msg?.key?.participant || msg?.key?.remoteJid || 'unknown');
    const now = Date.now();
    const previous = lastRun.get(who) || 0;
    if (now - previous < COOLDOWN_MS) {
      return reply(['⏳ Please wait a few seconds before starting another encryption job.']);
    }
    lastRun.set(who, now);

    try {
      const context = getContext(msg?.message);
      const quoted = context.quotedMessage ? unwrap(context.quotedMessage) : null;
      const directDocument = findDocument(msg?.message);
      const quotedDocument = findDocument(quoted);
      const document = directDocument || quotedDocument;
      const commandPayload = extractCommandPayload(msg?.message);
      const githubUrl = commandPayload.match(/https?:\/\/github\.com\/[^\s]+/i)?.[0]?.replace(/[),.]+$/, '');
      const startedAt = Date.now();

      if (document && isZipDocument(document) || githubUrl) {
        await reply([
          '🔐 Encryption job accepted.',
          githubUrl ? 'Source: public GitHub repository' : 'Source: uploaded ZIP archive',
          'Scanning archive safely and obfuscating JavaScript files only.',
          'Other file types will be preserved unchanged.'
        ]);

        const archive = githubUrl
          ? await downloadGithubRepo(githubUrl)
          : await downloadDocument(document, MAX_ARCHIVE_BYTES);
        const { buffer, stats } = await encryptZip(archive);
        if (buffer.length > MAX_OUTPUT_BYTES) throw new Error('Encrypted ZIP exceeds the 8 MB delivery limit.');
        const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
        await socket.sendMessage(from, {
          document: buffer,
          mimetype: 'application/zip',
          fileName: 'reddragon-encrypted.zip',
          caption: '✅ *REDDRAGON ENCRYPTION SUCCESS*\n' +
            '🔐 Engine: VEXIL MAX (JavaScript)\n' +
            '📦 JavaScript files protected: ' + stats.processed + '\n' +
            '📁 Other files preserved: ' + stats.unchanged + '\n' +
            '🧾 Total archive entries: ' + stats.entries + '\n' +
            '⏱️ Completed in: ' + elapsed + 's\n\n' +
            'Only .js, .cjs and .mjs files were obfuscated. Other languages and assets were kept unchanged. Test the project before deployment.'
        }, { quoted: msg });
        return;
      }

      let source = '';
      let outputName = 'pasted-code.encrypted.js';
      if (document) {
        if (!isJavaScriptDocument(document)) {
          return reply(['❌ Unsupported file type. Send a .js, .cjs, .mjs or .zip file.']);
        }
        const buffer = await downloadDocument(document, MAX_SOURCE_BYTES);
        source = buffer.toString('utf8');
        const base = safeFileName(document.fileName, 'javascript.js');
        outputName = base.replace(/\.(?:js|cjs|mjs)$/i, '') + '.encrypted.js';
      } else {
        source = cleanSource(commandPayload);
        if (!source && quoted) source = cleanSource(getText(quoted));
        if (!source) {
          return reply([
            '📌 *HOW TO USE*',
            '• Paste JavaScript after .encryptjava',
            '• Reply to a JavaScript message with .encryptjava',
            '• Send or reply to a .js/.cjs/.mjs file',
            '• Send or reply to a .zip archive',
            '• Encrypt a public GitHub repo:',
            '.encryptjava https://github.com/owner/repository',
            '',
            'For a branch: .encryptjava https://github.com/owner/repository/tree/branch'
          ]);
        }
      }

      const sourceBytes = Buffer.byteLength(source, 'utf8');
      if (!sourceBytes) return reply(['❌ The JavaScript source is empty.']);
      if (sourceBytes > MAX_SOURCE_BYTES) return reply(['❌ Source is too large. Maximum size is 150 KB.']);

      await reply([
        '🔐 Encryption job accepted.',
        'Engine: VEXIL MAX',
        'Preparing your JavaScript. Your original file will not be changed.'
      ]);
      const outputBuffer = await obfuscateJavaScript(source);
      if (outputBuffer.length > MAX_OUTPUT_BYTES) throw new Error('Protected output is larger than the 8 MB delivery limit.');
      await socket.sendMessage(from, {
        document: outputBuffer,
        mimetype: 'application/javascript',
        fileName: outputName,
        caption: '✅ *REDDRAGON ENCRYPTION SUCCESS*\n' +
          '🔐 Engine: VEXIL MAX\n' +
          '📄 Source size: ' + (sourceBytes / 1024).toFixed(1) + ' KB\n' +
          '📦 Output size: ' + (outputBuffer.length / 1024).toFixed(1) + ' KB\n\n' +
          'Your original source was not changed. Test the protected file in its target environment before using it.'
      }, { quoted: msg });
    } catch (error) {
      console.error('[ENCRYPTJAVA] Encryption failed:', error);
      await reply([
        '❌ *ENCRYPTION FAILED*',
        String(error?.message || error).slice(0, 260),
        'Check the file format and size, then try again.'
      ]);
    } finally {
      const cutoff = Date.now() - 10 * 60 * 1000;
      for (const [key, timestamp] of lastRun) {
        if (timestamp < cutoff) lastRun.delete(key);
      }
    }
  }
};
