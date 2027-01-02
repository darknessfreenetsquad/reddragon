'use strict';

const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const { redDragon, cleanFileName } = require('../lib/response-style');
const { decryptHat, decryptDark, decryptTLS, formatConfigLines, MAX_INPUT_BYTES } = require('../lib/vpn-config-decrypt');

const MAX_TEXT_REPLY_CHARS = 45000;

function unwrapOne(message) {
  if (!message || typeof message !== 'object') return message;
  return message.ephemeralMessage?.message ||
    message.viewOnceMessage?.message ||
    message.viewOnceMessageV2?.message ||
    message.viewOnceMessageV2Extension?.message ||
    message.documentWithCaptionMessage?.message ||
    message.groupStatusMessageV2?.message ||
    message.message || message;
}

function unwrapMessage(message) {
  let current = message;
  for (let i = 0; i < 8; i += 1) {
    const next = unwrapOne(current);
    if (!next || next === current) break;
    current = next;
  }
  return current;
}

function quotedMessageOf(msg) {
  let current = msg?.message;
  for (let i = 0; i < 8 && current; i += 1) {
    for (const part of Object.values(current)) {
      const quoted = part?.contextInfo?.quotedMessage;
      if (quoted) return quoted;
    }
    const next = unwrapOne(current);
    if (!next || next === current) break;
    current = next;
  }
  return null;
}

function documentFromQuoted(quotedMessage) {
  const content = unwrapMessage(quotedMessage);
  if (content?.documentMessage) return content.documentMessage;
  return null;
}

async function downloadDocument(documentMessage) {
  const stream = await downloadContentFromMessage(documentMessage, 'document');
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > MAX_INPUT_BYTES) throw new Error('Config file exceeds the 20 MB safety limit.');
    chunks.push(chunk);
  }
  const buffer = Buffer.concat(chunks);
  if (!buffer.length) throw new Error('The replied file is empty.');
  return buffer;
}

function privateRecipient(ctx) {
  if (!ctx.isGroup) return ctx.from;
  if (ctx.sender && String(ctx.sender).includes('@')) return ctx.sender;
  if (ctx.senderNumber) return `${String(ctx.senderNumber).replace(/\D/g, '')}@s.whatsapp.net`;
  return null;
}

function outputBody(decoded, command, senderNumber, footer) {
  const title = command === 'hat' ? 'HA TUNNEL CONFIG DECRYPTED' : command === 'dark' ? 'DARK TUNNEL CONFIG DECRYPTED' : 'TLS TUNNEL CONFIG DECRYPTED';
  const lines = [
    `USER: ${senderNumber || 'unknown'}`,
    `FORMAT: ${command === 'hat' ? 'HA Tunnel Plus (.hat)' : command === 'dark' ? 'Dark Tunnel (.dark)' : 'TLS Tunnel (.tls)'}`,
    '',
    ...formatConfigLines(decoded)
  ];
  return redDragon(title, lines, footer);
}

async function deliverDecoded(ctx, body, command) {
  const destination = privateRecipient(ctx);
  if (!destination || destination.endsWith('@g.us')) {
    throw new Error('Could not identify your private WhatsApp chat for secure delivery.');
  }

  if (body.length <= MAX_TEXT_REPLY_CHARS) {
    const options = !ctx.isGroup ? { quoted: ctx.msg } : undefined;
    await ctx.socket.sendMessage(destination, { text: body }, options);
  } else {
    const fileName = cleanFileName(`REDDRAGON-${command}-decoded-config.txt`);
    await ctx.socket.sendMessage(destination, {
      document: Buffer.from(body, 'utf8'),
      mimetype: 'text/plain',
      fileName,
      caption: redDragon('DECRYPTION COMPLETE', ['The full decoded configuration is attached privately.'], ctx.footer)
    });
  }

  if (ctx.isGroup) {
    await ctx.socket.sendMessage(ctx.from, {
      text: redDragon('DECRYPTION COMPLETE', ['The decoded configuration was sent privately to your chat.'], ctx.footer)
    }, { quoted: ctx.msg });
  }
}

module.exports = {
  commands: ['hat', 'dark', 'tls'],
  async run(ctx) {
    const { socket, from, msg, command, senderNumber, footer } = ctx;
    if (!ctx.isOwner) {
      await socket.sendMessage(from, {
        text: redDragon('OWNER ONLY', ['For safety, only the authorized REDDRAGON owner can decrypt VPN config secrets.'], footer)
      }, { quoted: msg });
      return;
    }
    const format = command === 'hat' ? 'HA Tunnel Plus .hat' : command === 'dark' ? 'Dark Tunnel .dark' : 'TLS Tunnel .tls';
    const quoted = quotedMessageOf(msg);
    const documentMessage = documentFromQuoted(quoted);

    if (!documentMessage) {
      await socket.sendMessage(from, {
        text: redDragon('VPN CONFIG DECRYPTOR', [`Reply to a ${format} document with .${command}.`, 'Decoded secrets are sent privately when used in a group.'], footer)
      }, { quoted: msg });
      return;
    }

    const fileName = String(documentMessage.fileName || '').trim();
    const expectedExtension = '.' + command;
    const fileExtension = fileName.match(/\.[^.\\/]+$/)?.[0]?.toLowerCase();
    if (fileExtension && fileExtension !== expectedExtension) {
      await socket.sendMessage(from, {
        text: redDragon('WRONG CONFIG FILE', [`.${command} expects a ${expectedExtension} file; the replied file is named ${fileName}.`], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const buffer = await downloadDocument(documentMessage);
      const decoded = command === 'hat' ? decryptHat(buffer) : command === 'dark' ? decryptDark(buffer) : decryptTLS(buffer);
      const body = outputBody(decoded, command, senderNumber, footer);
      await deliverDecoded(ctx, body, command);
    } catch (error) {
      console.error(`[${command.toUpperCase()} DECRYPT]`, error.message);
      await socket.sendMessage(from, {
        text: redDragon(`${command.toUpperCase()} DECRYPT FAILED`, [error.message || 'Could not decrypt this config file.'], footer)
      }, { quoted: msg });
    }
  }
};

module.exports._helpers = { quotedMessageOf, documentFromQuoted, formatConfigLines: formatConfigLines };
