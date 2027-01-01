'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const express = require('express');
const multer = require('multer');
const yauzl = require('yauzl');
const yazl = require('yazl');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

const PORT = Number(process.env.PORT || 6989);
const TOKEN = String(process.env.REDDRAGON_ENCRYPTION_TOKEN || '');
const KEY_DIR = path.resolve(process.env.REDDRAGON_KEY_DIR || path.join(__dirname, 'data', 'keys'));
const MAX_UPLOAD = Math.max(1, Number(process.env.REDDRAGON_MAX_UPLOAD_MB || 8)) * 1024 * 1024;
const MAX_EXPANDED = 25 * 1024 * 1024;
const MAX_JS = 150 * 1024;
const MAX_ENTRIES = 300;
const MAGIC = Buffer.from('RDRGNC01');
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_UPLOAD, files: 1 } });
let activeJobs = 0;
function jobGate(req, res, next) {
  if (activeJobs >= 1) return res.status(429).json({ ok: false, error: 'PANEL_BUSY_TRY_AGAIN' });
  activeJobs += 1;
  let released = false;
  const release = () => { if (!released) { released = true; activeJobs = Math.max(0, activeJobs - 1); } };
  res.once('finish', release);
  res.once('close', release);
  next();
}

if (!TOKEN || TOKEN.length < 32) {
  console.error('[REDDRAGON-CRYPT] Set REDDRAGON_ENCRYPTION_TOKEN to a random secret of at least 32 characters.');
  process.exit(1);
}

function loadKeys() {
  fs.mkdirSync(KEY_DIR, { recursive: true, mode: 0o700 });
  const privatePath = path.join(KEY_DIR, 'reddragon-private.pem');
  const publicPath = path.join(KEY_DIR, 'reddragon-public.pem');
  if (fs.existsSync(privatePath) && fs.existsSync(publicPath)) {
    return { privateKey: fs.readFileSync(privatePath), publicKey: fs.readFileSync(publicPath) };
  }
  if (fs.existsSync(privatePath) || fs.existsSync(publicPath)) {
    throw new Error('Only one RSA key file exists. Restore the matching pair from backup; refusing to overwrite it.');
  }
  const pair = crypto.generateKeyPairSync('rsa', {
    modulusLength: 3072,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });
  fs.writeFileSync(privatePath, pair.privateKey, { mode: 0o600, flag: 'wx' });
  fs.writeFileSync(publicPath, pair.publicKey, { mode: 0o644, flag: 'wx' });
  return pair;
}

const keys = loadKeys();

function auth(req, res, next) {
  const header = String(req.headers.authorization || '');
  const supplied = header.startsWith('Bearer ') ? header.slice(7) : '';
  const a = Buffer.from(supplied);
  const b = Buffer.from(TOKEN);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ ok: false, error: 'UNAUTHORIZED' });
  }
  next();
}

function safeName(name, fallback = 'file.bin') {
  const base = path.basename(String(name || fallback)).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base || fallback;
}

function encryptBuffer(input, originalName) {
  const dataKey = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', dataKey, iv);
  const ciphertext = Buffer.concat([cipher.update(input), cipher.final()]);
  const tag = cipher.getAuthTag();
  const wrappedKey = crypto.publicEncrypt({
    key: keys.publicKey,
    padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
    oaepHash: 'sha256'
  }, dataKey);
  const header = Buffer.from(JSON.stringify({
    v: 1, alg: 'AES-256-GCM+RSA-OAEP-256',
    name: safeName(originalName), key: wrappedKey.toString('base64'),
    iv: iv.toString('base64'), tag: tag.toString('base64')
  }));
  const length = Buffer.alloc(4);
  length.writeUInt32BE(header.length);
  return Buffer.concat([MAGIC, length, header, ciphertext]);
}

function decryptBuffer(input) {
  if (!Buffer.isBuffer(input) || input.length < 12 || !input.subarray(0, 8).equals(MAGIC)) {
    throw new Error('Not a RedDragon encrypted file (RDRGNC01 header missing).');
  }
  const headerLength = input.readUInt32BE(8);
  if (!headerLength || headerLength > 16 * 1024 || 12 + headerLength > input.length) {
    throw new Error('Encrypted file header is invalid.');
  }
  const header = JSON.parse(input.subarray(12, 12 + headerLength).toString('utf8'));
  if (header.v !== 1 || header.alg !== 'AES-256-GCM+RSA-OAEP-256') throw new Error('Unsupported RedDragon encryption format.');
  const dataKey = crypto.privateDecrypt({
    key: keys.privateKey,
    padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
    oaepHash: 'sha256'
  }, Buffer.from(header.key, 'base64'));
  const decipher = crypto.createDecipheriv('aes-256-gcm', dataKey, Buffer.from(header.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(header.tag, 'base64'));
  const body = input.subarray(12 + headerLength);
  return { buffer: Buffer.concat([decipher.update(body), decipher.final()]), name: safeName(header.name, 'decrypted.bin') };
}

function zipPath(raw) {
  if (!raw || raw.includes('\0')) throw new Error('ZIP contains an invalid path.');
  const normalized = raw.replace(/\\/g, '/');
  if (normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized)) throw new Error('ZIP contains an absolute path.');
  const parts = normalized.split('/');
  if (parts.some(p => p === '..')) throw new Error('ZIP path traversal rejected.');
  const clean = parts.filter(p => p && p !== '.').join('/');
  if (!clean) throw new Error('ZIP contains an empty path.');
  return clean + (normalized.endsWith('/') ? '/' : '');
}

function readEntry(zip, entry, max) {
  return new Promise((resolve, reject) => {
    zip.openReadStream(entry, (err, stream) => {
      if (err) return reject(err);
      const chunks = []; let size = 0;
      stream.on('data', chunk => {
        size += chunk.length;
        if (size > max) stream.destroy(new Error('ZIP entry exceeds safety limit.'));
        else chunks.push(chunk);
      });
      stream.once('error', reject);
      stream.once('end', () => resolve(Buffer.concat(chunks)));
    });
  });
}

async function transformZip(input, mode) {
  if (input.length > MAX_UPLOAD) throw new Error('ZIP upload exceeds configured upload limit.');
  const zip = await new Promise((resolve, reject) => yauzl.fromBuffer(input, {
    lazyEntries: true, decodeStrings: true, validateEntrySizes: true, strictFileNames: true
  }, (err, z) => err ? reject(err) : resolve(z)));
  const outZip = new yazl.ZipFile();
  const outputChunks = []; let outputBytes = 0;
  const outputPromise = new Promise((resolve, reject) => {
    outZip.outputStream.on('data', c => {
      outputBytes += c.length;
      if (outputBytes > MAX_UPLOAD) outZip.outputStream.destroy(new Error('Processed ZIP exceeds output limit.'));
      else outputChunks.push(c);
    });
    outZip.outputStream.once('error', reject);
    outZip.outputStream.once('end', () => resolve(Buffer.concat(outputChunks)));
  });
  const stats = { processed: 0, unchanged: 0, entries: 0, expanded: 0 };
  const seen = new Set();
  const outputPaths = new Set();
  const processing = new Promise((resolve, reject) => {
    let settled = false;
    const fail = e => { if (!settled) { settled = true; try { zip.close(); } catch {} reject(e); } };
    const next = () => zip.readEntry();
    zip.once('error', fail);
    zip.once('end', () => { if (!settled) { settled = true; outZip.end(); resolve(); } });
    zip.on('entry', async entry => {
      try {
        stats.entries++;
        if (stats.entries > MAX_ENTRIES) throw new Error('ZIP contains more than 300 entries.');
        const name = zipPath(entry.fileName);
        if (seen.has(name)) throw new Error('ZIP contains duplicate paths.');
        seen.add(name);
        if (((entry.externalFileAttributes >>> 16) & 0xF000) === 0xA000) throw new Error('ZIP symlinks are not supported.');
        if (name.endsWith('/')) {
          if (outputPaths.has(name)) throw new Error('ZIP output path collision: ' + name);
          outputPaths.add(name);
          outZip.addEmptyDirectory(name);
          return next();
        }
        const declared = Number(entry.uncompressedSize || 0);
        stats.expanded += declared;
        if (stats.expanded > MAX_EXPANDED) throw new Error('ZIP expands beyond 25 MB.');
        const content = await readEntry(zip, entry, Math.max(declared, 1));
        if (content.length !== declared) throw new Error('ZIP entry size mismatch.');
        let target = name, result = content;
        if (mode === 'encrypt' && /\.(?:js|cjs|mjs)$/i.test(name)) {
          if (content.length > MAX_JS) throw new Error('JavaScript entry exceeds 150 KB: ' + name);
          result = encryptBuffer(content, path.posix.basename(name));
          target = name + '.rdenc'; stats.processed++;
        } else if (mode === 'decrypt' && name.toLowerCase().endsWith('.rdenc')) {
          const decoded = decryptBuffer(content);
          target = name.slice(0, -6);
          if (!target || target.includes('/') && path.posix.basename(target) !== decoded.name) {
            target = path.posix.join(path.posix.dirname(target), decoded.name);
          }
          result = decoded.buffer; stats.processed++;
        } else {
          stats.unchanged++;
        }
        if (outputPaths.has(target)) throw new Error('ZIP output path collision: ' + target);
        outputPaths.add(target);
        outZip.addBuffer(result, target);
        next();
      } catch (e) { fail(e); }
    });
    next();
  });
  try {
    await processing;
    const buffer = await outputPromise;
    if (!stats.entries) throw new Error('ZIP archive is empty.');
    return { buffer, stats };
  } catch (e) {
    try { zip.close(); } catch {}
    try { outZip.outputStream.destroy(); } catch {}
    throw e;
  }
}

async function fetchGithubZip(url) {
  let u;
  try { u = new URL(url); } catch { throw new Error('Invalid GitHub URL.'); }
  if (u.hostname !== 'github.com' || u.username || u.password) throw new Error('Only public github.com repository URLs are accepted.');
  const p = u.pathname.split('/').filter(Boolean);
  if (p.length < 2) throw new Error('Use https://github.com/owner/repository.');
  const owner = p[0], repo = p[1].replace(/\.git$/i, '');
  if (!/^[\w.-]{1,100}$/.test(owner) || !/^[\w.-]{1,100}$/.test(repo)) throw new Error('Invalid GitHub repository path.');
  let ref = '';
  if (p[2] === 'tree' && p.length > 3) ref = '/' + p.slice(3).map(encodeURIComponent).join('/');
  const archiveUrl = 'https://api.github.com/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo) + '/zipball' + ref;
  const response = await axios.get(archiveUrl, {
    responseType: 'arraybuffer', timeout: 30000, maxContentLength: MAX_UPLOAD,
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'RedDragon-Encryption-Service' }
  });
  return Buffer.from(response.data);
}

app.get('/health', (_req, res) => res.json({ ok: true, service: 'reddragon-encryption', version: 1 }));
app.get('/v1/status', auth, (_req, res) => res.json({ ok: true, algorithms: ['AES-256-GCM', 'RSA-OAEP-SHA256'], keyReady: true }));

app.post('/v1/encrypt', auth, jobGate, (req, res, next) => {
  if (req.is('application/json')) return next();
  upload.single('file')(req, res, next);
}, async (req, res) => {
  try {
    let input, filename;
    if (req.body?.github_url) {
      input = await fetchGithubZip(String(req.body.github_url));
      filename = 'github-repository.zip';
    } else {
      if (!req.file) return res.status(400).json({ ok: false, error: 'FILE_REQUIRED' });
      input = req.file.buffer; filename = req.file.originalname || 'upload.bin';
    }
    const isZip = filename.toLowerCase().endsWith('.zip') || (input[0] === 0x50 && input[1] === 0x4b);
    if (isZip) {
      const result = await transformZip(input, 'encrypt');
      return res.type('application/zip').set('Content-Disposition', 'attachment; filename="reddragon-encrypted.zip"')
        .set('X-RedDragon-Processed', String(result.stats.processed)).set('X-RedDragon-Unchanged', String(result.stats.unchanged)).send(result.buffer);
    }
    const output = encryptBuffer(input, filename);
    return res.type('application/octet-stream').set('Content-Disposition', 'attachment; filename="' + safeName(filename) + '.rdenc"').send(output);
  } catch (e) { res.status(400).json({ ok: false, error: String(e.message || e).slice(0, 240) }); }
});

app.post('/v1/decrypt', auth, jobGate, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ ok: false, error: 'FILE_REQUIRED' });
    const input = req.file.buffer;
    const isZip = req.file.originalname.toLowerCase().endsWith('.zip') || (input[0] === 0x50 && input[1] === 0x4b);
    if (isZip) {
      const result = await transformZip(input, 'decrypt');
      return res.type('application/zip').set('Content-Disposition', 'attachment; filename="reddragon-decrypted.zip"')
        .set('X-RedDragon-Processed', String(result.stats.processed)).set('X-RedDragon-Unchanged', String(result.stats.unchanged)).send(result.buffer);
    }
    const result = decryptBuffer(input);
    return res.type('application/octet-stream').set('Content-Disposition', 'attachment; filename="' + result.name + '"').send(result.buffer);
  } catch (e) { res.status(400).json({ ok: false, error: String(e.message || e).slice(0, 240) }); }
});

app.listen(PORT, '0.0.0.0', () => console.log('[REDDRAGON-CRYPT] Listening on ' + PORT + '; key directory: ' + KEY_DIR));
