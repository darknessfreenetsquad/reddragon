'use strict';

const crypto = require('crypto');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['password', 'hash', 'base64', 'uuid'],
  async run(ctx) {
    const { socket, from, msg, command, args = [], footer } = ctx;
    if (command === 'password') {
      const length = Number(args[0] || 16);
      if (!Number.isInteger(length) || length < 8 || length > 64) {
        await socket.sendMessage(from, { text: redDragon('PASSWORD GENERATOR', ['Usage: .password <length>', 'Example: .password 20', 'Length must be between 8 and 64.'], footer) }, { quoted: msg });
        return;
      }
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*_-+=';
      let password = '';
      for (let i = 0; i < length; i++) password += alphabet[crypto.randomInt(0, alphabet.length)];
      await socket.sendMessage(from, { text: redDragon('SECURE PASSWORD', ['Length: ' + length, 'Password: ' + password, 'Keep it private and store it safely.'], footer) }, { quoted: msg });
      return;
    }
    if (command === 'hash') {
      const value = args.join(' ');
      if (!value) {
        await socket.sendMessage(from, { text: redDragon('SHA-256 HASH', ['Usage: .hash <text>', 'Example: .hash RED XMD'], footer) }, { quoted: msg });
        return;
      }
      const digest = crypto.createHash('sha256').update(value, 'utf8').digest('hex');
      await socket.sendMessage(from, { text: redDragon('SHA-256 HASH', ['Input: ' + value.slice(0, 120), 'Hash: ' + digest], footer) }, { quoted: msg });
      return;
    }
    if (command === 'base64') {
      const mode = String(args[0] || '').toLowerCase();
      const value = args.slice(1).join(' ');
      if (!['encode', 'decode'].includes(mode) || !value) {
        await socket.sendMessage(from, { text: redDragon('BASE64 TOOL', ['Usage: .base64 encode <text>', '.base64 decode <base64>', 'Example: .base64 encode RED XMD'], footer) }, { quoted: msg });
        return;
      }
      if (mode === 'encode') {
        const encoded = Buffer.from(value, 'utf8').toString('base64');
        await socket.sendMessage(from, { text: redDragon('BASE64 ENCODE', ['Result: ' + encoded], footer) }, { quoted: msg });
        return;
      }
      const compact = value.replace(/\s+/g, '');
      if (!/^[A-Za-z0-9+/]*={0,2}$/.test(compact) || compact.length % 4 === 1) {
        await socket.sendMessage(from, { text: redDragon('BASE64 DECODE', ['Invalid Base64 input.'], footer) }, { quoted: msg });
        return;
      }
      const decoded = Buffer.from(compact, 'base64');
      const canonical = decoded.toString('base64').replace(/=+$/, '');
      if (canonical !== compact.replace(/=+$/, '')) {
        await socket.sendMessage(from, { text: redDragon('BASE64 DECODE', ['Invalid Base64 input.'], footer) }, { quoted: msg });
        return;
      }
      const result = decoded.toString('utf8');
      if (result.includes('\uFFFD')) {
        await socket.sendMessage(from, { text: redDragon('BASE64 DECODE', ['Decoded bytes are not valid UTF-8 text.'], footer) }, { quoted: msg });
        return;
      }
      await socket.sendMessage(from, { text: redDragon('BASE64 DECODE', ['Result: ' + result.slice(0, 3500)], footer) }, { quoted: msg });
      return;
    }
    const id = crypto.randomUUID();
    await socket.sendMessage(from, { text: redDragon('UUID GENERATOR', ['UUID v4: ' + id], footer) }, { quoted: msg });
  }
};
