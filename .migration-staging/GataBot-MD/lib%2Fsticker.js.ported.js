'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const MAX_INPUT_BYTES = 20 * 1024 * 1024;
const MAX_STICKER_BYTES = 1_000_000;
const MAX_OUTPUT_BYTES = 2 * 1024 * 1024;
const MAX_CONVERSION_MS = 30_000;
const MAX_ANIMATION_SECONDS = 10;

let sharp;
let ffmpegPath;
try {
  sharp = require('sharp');
} catch {}
try {
  ffmpegPath = require('ffmpeg-static');
} catch {}

function identifyInput(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new TypeError('Sticker input must be a non-empty Buffer.');
  }
  if (buffer.length > MAX_INPUT_BYTES) {
    throw new RangeError(`Sticker input exceeds the ${MAX_INPUT_BYTES}-byte limit.`);
  }

  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { ext: 'png', mime: 'image/png', animated: false };
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg', animated: false };
  }
  if (buffer.length >= 6 && (buffer.toString('ascii', 0, 6) === 'GIF87a' || buffer.toString('ascii', 0, 6) === 'GIF89a')) {
    return { ext: 'gif', mime: 'image/gif', animated: true };
  }
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
    return { ext: 'webp', mime: 'image/webp', animated: false };
  }
  if (buffer.length >= 12 && buffer.toString('ascii', 4, 8) === 'ftyp') {
    return { ext: 'mp4', mime: 'video/mp4', animated: true };
  }
  if (buffer.length >= 4 && buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
    return { ext: 'webm', mime: 'video/webm', animated: true };
  }
  throw new TypeError('Unsupported media type; use PNG, JPEG, GIF, WebP, MP4, or WebM data.');
}

function asBuffer(input) {
  if (input && !Buffer.isBuffer(input) && ArrayBuffer.isView(input)) {
    return Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  }
  return input;
}

function rejectRemoteUrl(url) {
  if (url) {
    throw new TypeError('Remote URLs are not fetched by this library; download and validate the media, then pass its Buffer.');
  }
}

async function runFfmpeg(inputPath, outputPath, size) {
  if (!ffmpegPath) throw new Error('ffmpeg-static is not available.');

  const scale = `scale=w='min(${size},iw)':h='min(${size},ih)':force_original_aspect_ratio=decrease,pad=${size}:${size}:(ow-iw)/2:(oh-ih)/2:color=0x00000000,fps=15`;
  await new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath, [
      '-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-threads', '1',
      '-i', inputPath, '-an', '-t', String(MAX_ANIMATION_SECONDS), '-frames:v', String(MAX_ANIMATION_SECONDS * 15),
      '-vf', scale, '-vcodec', 'libwebp', '-loop', '0', '-preset', 'default',
      '-quality', '70', '-compression_level', '6', '-fs', String(MAX_OUTPUT_BYTES), outputPath
    ], { stdio: ['ignore', 'ignore', 'pipe'] });

    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('Sticker conversion exceeded the 30-second time limit.'));
    }, MAX_CONVERSION_MS);
    child.stderr.on('data', (chunk) => {
      if (stderr.length < 8_000) stderr += chunk.toString();
    });
    child.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg failed: ${stderr.trim() || `exit code ${code}`}`));
    });
  });

  const result = await fs.readFile(outputPath);
  if (result.length > MAX_OUTPUT_BYTES) {
    throw new RangeError('Converted sticker exceeds the output-size limit.');
  }
  return result;
}

async function convertWithFfmpeg(img, size = 320) {
  const input = asBuffer(img);
  const type = identifyInput(input);
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'reddragon-sticker-'));
  const inputPath = path.join(tempDir, `input-${crypto.randomBytes(6).toString('hex')}.${type.ext}`);
  const outputPath = path.join(tempDir, 'output.webp');
  try {
    await fs.writeFile(inputPath, input, { flag: 'wx', mode: 0o600 });
    return await runFfmpeg(inputPath, outputPath, size);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

async function sticker6(img, url) {
  rejectRemoteUrl(url);
  let result = await convertWithFfmpeg(img, 320);
  if (result.length > MAX_STICKER_BYTES) {
    result = await sticker6_compress(img, null);
  }
  return result;
}

async function sticker6_compress(img, url) {
  rejectRemoteUrl(url);
  return convertWithFfmpeg(img, 224);
}

async function sticker5(img, url) {
  rejectRemoteUrl(url);
  const input = asBuffer(img);
  const type = identifyInput(input);
  if (!sharp) throw new Error('sharp is not available for the static-image fallback.');
  if (type.animated) {
    throw new Error('Animated or video input requires the ffmpeg conversion path.');
  }
  return sharp(input, { limitInputPixels: 40_000_000 })
    .resize(320, 320, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 70, effort: 4 })
    .toBuffer();
}

function webpChunks(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12 || buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WEBP') {
    throw new TypeError('Sticker data is not a valid WebP file.');
  }
  const chunks = [];
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4);
    const length = buffer.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd > buffer.length) throw new TypeError('WebP contains a malformed chunk.');
    if (id !== 'EXIF') chunks.push({ id, data: buffer.subarray(dataStart, dataEnd) });
    offset = dataEnd + (length & 1);
  }
  if (offset !== buffer.length) throw new TypeError('WebP contains trailing or malformed data.');
  return chunks;
}

function encodeWebpChunk(id, data) {
  const header = Buffer.alloc(8);
  header.write(id, 0, 4, 'ascii');
  header.writeUInt32LE(data.length, 4);
  return data.length & 1 ? Buffer.concat([header, data, Buffer.alloc(1)]) : Buffer.concat([header, data]);
}

async function addExif(webpSticker, packname, author, categories = [''], extra = {}) {
  const chunks = webpChunks(webpSticker);
  const metadata = {
    'sticker-pack-id': crypto.randomBytes(32).toString('hex'),
    'sticker-pack-name': String(packname || ''),
    'sticker-pack-publisher': String(author || ''),
    emojis: Array.isArray(categories) ? categories : [''],
    ...(extra && typeof extra === 'object' && !Array.isArray(extra) ? extra : {})
  };
  const jsonBuffer = Buffer.from(JSON.stringify(metadata), 'utf8');
  if (jsonBuffer.length > 64 * 1024) throw new RangeError('Sticker metadata exceeds the 64 KB limit.');

  const exifHeader = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00,
    0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x16, 0x00, 0x00, 0x00
  ]);
  const exif = Buffer.concat([exifHeader, jsonBuffer]);
  exif.writeUIntLE(jsonBuffer.length, 14, 4);
  chunks.push({ id: 'EXIF', data: exif });

  const encodedChunks = chunks.map(({ id, data }) => encodeWebpChunk(id, data));
  const body = Buffer.concat([Buffer.from('WEBP', 'ascii'), ...encodedChunks]);
  const riffHeader = Buffer.alloc(8);
  riffHeader.write('RIFF', 0, 4, 'ascii');
  riffHeader.writeUInt32LE(body.length, 4);
  return Buffer.concat([riffHeader, body]);
}

async function sticker(img, url, ...args) {
  rejectRemoteUrl(url);
  let lastError;
  for (const convert of [sticker6, sticker5]) {
    try {
      const result = await convert(img, null, ...args);
      if (result.length >= 12 && result.toString('ascii', 0, 4) === 'RIFF' && result.toString('ascii', 8, 12) === 'WEBP') {
        try {
          return await addExif(result, ...args);
        } catch (error) {
          console.error('Unable to add sticker metadata:', error);
          return result;
        }
      }
      throw new Error('The converter did not return WebP data.');
    } catch (error) {
      lastError = error;
    }
  }
  console.error('Sticker conversion failed:', lastError);
  throw lastError;
}

const support = Object.freeze({
  ffmpeg: Boolean(ffmpegPath),
  ffprobe: false,
  ffmpegWebp: Boolean(ffmpegPath),
  convert: Boolean(sharp),
  magick: false,
  gm: false,
  find: false
});

module.exports = { sticker, sticker6, sticker6_compress, sticker5, addExif, support };
