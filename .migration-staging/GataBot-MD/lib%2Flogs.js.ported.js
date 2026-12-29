'use strict';

// Bounded process.stdout capture utility adapted for CommonJS.
// Captured output may contain sensitive data; only expose it to trusted code.
const capturedChunks = [];
const originalWrite = process.stdout.write.bind(process.stdout);
let maxChunks = 200;
let modified = false;

function disable() {
  if (!modified) return false;
  process.stdout.write = originalWrite;
  modified = false;
  return true;
}

function captureStdout(maxLength = 200) {
  const requestedLimit = Number.isFinite(maxLength) ? Math.floor(maxLength) : 200;
  maxChunks = Math.max(0, requestedLimit);
  while (capturedChunks.length > maxChunks) capturedChunks.shift();

  if (!modified) {
    process.stdout.write = function writeWithCapture(chunk, encoding, callback) {
      let captured;
      if (typeof chunk === 'string') {
        captured = Buffer.from(chunk, typeof encoding === 'string' ? encoding : undefined);
      } else if (Buffer.isBuffer(chunk) || chunk instanceof Uint8Array) {
        captured = Buffer.from(chunk);
      }

      if (captured && maxChunks > 0) {
        capturedChunks.push(captured);
        while (capturedChunks.length > maxChunks) capturedChunks.shift();
      }

      return originalWrite(chunk, encoding, callback);
    };
    modified = true;
  }

  return module.exports;
}

captureStdout.disable = disable;
Object.defineProperty(captureStdout, 'isModified', {
  enumerable: true,
  get() {
    return modified;
  }
});
captureStdout.logs = function logs() {
  return Buffer.concat(capturedChunks);
};

module.exports = captureStdout;
