'use strict';

const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ffmpegPath = require('ffmpeg-static');

function normalizeExtension(extension) {
  const value = String(extension || '').replace(/^\./, '');
  if (value && !/^[a-z0-9]+$/i.test(value)) {
    throw new TypeError('File extension must contain only letters and numbers.');
  }
  return value;
}

/**
 * Run FFmpeg on an input buffer and return the generated file and its contents.
 * The caller should invoke `delete()` when the generated file is no longer needed.
 *
 * @param {Buffer} buffer Input media data.
 * @param {string[]} args FFmpeg arguments placed after the input file.
 * @param {string} inputExtension Input file extension.
 * @param {string} outputExtension Output file extension.
 * @returns {Promise<{data: Buffer, filename: string, delete: () => Promise<void>} >}
 */
async function ffmpeg(buffer, args = [], inputExtension = '', outputExtension = '') {
  if (!Buffer.isBuffer(buffer)) throw new TypeError('Media input must be a Buffer.');
  if (!Array.isArray(args) || args.some((arg) => typeof arg !== 'string')) {
    throw new TypeError('FFmpeg arguments must be an array of strings.');
  }
  if (!ffmpegPath) throw new Error('The ffmpeg-static package did not provide an FFmpeg binary.');

  const inputExt = normalizeExtension(inputExtension);
  const outputExt = normalizeExtension(outputExtension);
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'reddragon-converter-'));
  const inputPath = path.join(workDir, `input${inputExt ? `.${inputExt}` : ''}`);
  const outputPath = path.join(workDir, `output${outputExt ? `.${outputExt}` : ''}`);

  try {
    await fs.writeFile(inputPath, buffer);
    await new Promise((resolve, reject) => {
      let settled = false;
      const finish = (error) => {
        if (settled) return;
        settled = true;
        if (error) reject(error);
        else resolve();
      };

      let child;
      try {
        child = spawn(ffmpegPath, ['-y', '-i', inputPath, ...args, outputPath], {
          stdio: 'ignore'
        });
      } catch (error) {
        finish(error);
        return;
      }

      child.once('error', finish);
      child.once('close', (code, signal) => {
        if (code === 0) return finish();
        finish(new Error(`FFmpeg conversion failed (exit code ${code}${signal ? `, signal ${signal}` : ''}).`));
      });
    });

    const data = await fs.readFile(outputPath);
    let deleted = false;
    return {
      data,
      filename: outputPath,
      async delete() {
        if (deleted) return;
        deleted = true;
        await fs.rm(workDir, { recursive: true, force: true });
      }
    };
  } catch (error) {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
    throw error;
  }
}

/** Convert audio into Ogg/Opus suitable for WhatsApp push-to-talk messages. */
function toPTT(buffer, extension) {
  return ffmpeg(buffer, ['-vn', '-c:a', 'libopus', '-b:a', '128k', '-vbr', 'on'], extension, 'ogg');
}

/** Convert audio into Opus format suitable for WhatsApp audio messages. */
function toAudio(buffer, extension) {
  return ffmpeg(
    buffer,
    ['-vn', '-c:a', 'libopus', '-b:a', '128k', '-vbr', 'on', '-compression_level', '10'],
    extension,
    'opus'
  );
}

/** Convert video to MP4 using H.264 video and AAC audio. */
function toVideo(buffer, extension) {
  return ffmpeg(
    buffer,
    ['-c:v', 'libx264', '-c:a', 'aac', '-ab', '128k', '-ar', '44100', '-crf', '32', '-preset', 'slow'],
    extension,
    'mp4'
  );
}

module.exports = { toAudio, toPTT, toVideo, ffmpeg };
