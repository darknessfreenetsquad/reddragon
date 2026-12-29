'use strict';

const { execFile } = require('child_process');
const { promisify } = require('util');
const { redDragon } = require('../../lib/response-style');

const execFileAsync = promisify(execFile);
const COMMAND_TIMEOUT_MS = 120000;
const MAX_OUTPUT_BYTES = 128 * 1024;
const SHARE_IMAGE_PATTERN = /https:\/\/[^\s"'<>]+?\.png(?:\?[^\s"'<>]*)?/i;

module.exports = {
  commands: ['speedtes', 'speedtest', 'tespeed', 'testspeed'],

  async run(ctx) {
    const { socket, from, msg, footer } = ctx;

    await socket.sendMessage(from, {
      text: redDragon('SPEED TEST', ['Running a speed test; this can take up to two minutes.'], footer)
    }, { quoted: msg });

    try {
      // Use a fixed executable and argument list; no shell or user-controlled command input.
      const { stdout, stderr } = await execFileAsync('speedtest-cli', ['--secure', '--share'], {
        timeout: COMMAND_TIMEOUT_MS,
        maxBuffer: MAX_OUTPUT_BYTES,
        windowsHide: true
      });
      const output = String(stdout || '').trim();
      const errorOutput = String(stderr || '').trim();
      const imageUrl = output.match(SHARE_IMAGE_PATTERN);

      if (imageUrl) {
        await socket.sendMessage(from, {
          image: { url: imageUrl[0] },
          caption: redDragon('SPEED TEST RESULTS', output.split(/\r?\n/).filter(Boolean), footer)
        }, { quoted: msg });
        return;
      }

      if (output) {
        await socket.sendMessage(from, {
          text: redDragon('SPEED TEST RESULTS', output.split(/\r?\n/).filter(Boolean), footer)
        }, { quoted: msg });
        return;
      }

      const detail = errorOutput ? errorOutput.split(/\r?\n/).filter(Boolean).slice(0, 8) : ['The speed-test utility returned no results.'];
      await socket.sendMessage(from, {
        text: redDragon('SPEED TEST FAILED', detail, footer)
      }, { quoted: msg });
    } catch (error) {
      const message = error && error.code === 'ENOENT'
        ? 'The speedtest-cli executable is not installed or is not available on PATH.'
        : (error && error.killed ? 'The speed test exceeded its two-minute time limit.' : 'The speed test could not be completed.');
      await socket.sendMessage(from, {
        text: redDragon('SPEED TEST FAILED', [message], footer)
      }, { quoted: msg });
    }
  }
};
