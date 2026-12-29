'use strict';

const axios = require('axios');
const { sticker } = require('../lib/sticker');
const { redDragon } = require('../lib/response-style');

const KISS_API = 'https://nekos.life/api/kiss';

function getContextInfo(msg) {
  const content = msg?.message || {};
  const message = content.ephemeralMessage?.message
    || content.viewOnceMessage?.message
    || content.viewOnceMessageV2?.message
    || content;
  return message.extendedTextMessage?.contextInfo
    || message.imageMessage?.contextInfo
    || message.videoMessage?.contextInfo
    || message.documentMessage?.contextInfo
    || {};
}

function normalizeJid(value) {
  if (typeof value !== 'string') return null;
  const jid = value.trim();
  if (/^\d+@s\.whatsapp\.net$/.test(jid) || /^\d+-\d+@g\.us$/.test(jid)) return jid;
  return null;
}

function getTargets(msg, args, sender) {
  const info = getContextInfo(msg);
  const targets = [];

  for (const mentioned of info.mentionedJid || []) {
    const jid = normalizeJid(mentioned);
    if (jid && !targets.includes(jid)) targets.push(jid);
  }

  const quotedSender = normalizeJid(info.participant);
  if (quotedSender && !targets.includes(quotedSender)) targets.push(quotedSender);

  // Accept an explicit @number argument when the platform did not populate mentions.
  for (const arg of Array.isArray(args) ? args : []) {
    const match = String(arg).match(/^@?(\d{5,20})$/);
    if (match) {
      const jid = `${match[1]}@s.whatsapp.net`;
      if (!targets.includes(jid)) targets.push(jid);
    }
  }

  if (targets.length === 0 && sender) targets.push(sender);
  return targets;
}

function displayJid(jid) {
  return `+${jid.split('@')[0]}`;
}

module.exports = {
  commands: ['kiss', 'skiss', 'kis', 'besos', 'beso', 'besar', 'besando'],

  async run(ctx) {
    const { socket, from, msg, args } = ctx;
    const sender = normalizeJid(msg?.key?.participant || msg?.key?.remoteJid);

    try {
      const response = await axios.get(KISS_API, {
        timeout: 10000,
        maxContentLength: 1024 * 1024,
        maxBodyLength: 1024 * 1024,
        headers: { Accept: 'application/json' }
      });
      const imageUrl = response.data?.url;
      if (typeof imageUrl !== 'string') throw new Error('The kiss service did not return an image URL.');

      const parsedUrl = new URL(imageUrl);
      if (parsedUrl.protocol !== 'https:') throw new Error('The kiss service returned an unsupported image URL.');

      const targets = getTargets(msg, args, sender);
      const senderLabel = sender ? displayJid(sender) : 'the sender';
      const targetLabels = targets.map(jid => jid === sender ? 'someone' : displayJid(jid));
      const stickerBuffer = await sticker(
        null,
        parsedUrl.toString(),
        `${senderLabel} is kissing ${targetLabels.join(', ') || 'someone'}`,
        'Red Dragon'
      );

      await socket.sendMessage(from, { sticker: stickerBuffer }, { quoted: msg });
    } catch (error) {
      const detail = error?.message ? `Reason: ${error.message}` : 'Please try again later.';
      await socket.sendMessage(from, {
        text: redDragon('Kiss sticker unavailable', [detail])
      }, { quoted: msg });
    }
  }
};
