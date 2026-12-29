'use strict';

const axios = require('axios');
const { sticker } = require('../lib/sticker');
const { redDragon } = require('../lib/response-style');

const IMAGE_API = 'https://api.waifu.pics/sfw/pat';

function getContextInfo(msg) {
  const content = msg?.message || {};
  const names = [
    'extendedTextMessage', 'imageMessage', 'videoMessage', 'documentMessage',
    'stickerMessage', 'buttonsResponseMessage', 'templateButtonReplyMessage'
  ];

  for (const name of names) {
    const info = content[name]?.contextInfo;
    if (info) return info;
  }
  return {};
}

function normalizeJid(value) {
  if (typeof value !== 'string' || !value) return null;
  return value.includes('@') ? value : `${value}@s.whatsapp.net`;
}

function phoneLabel(jid) {
  return `+${jid.split('@')[0]}`;
}

function makeDescription(sender, recipients) {
  const recipientNames = recipients.map(jid => (
    jid === sender ? 'someone' : phoneLabel(jid)
  ));
  return `${phoneLabel(sender)} gave a pat to ${recipientNames.join(', ')}`;
}

async function sendFailure(socket, from, msg) {
  let text = 'I could not fetch or create the pat sticker. Please try again later.';
  try {
    text = redDragon('Pat sticker unavailable', [text]);
  } catch (_) {
    // Keep a plain English fallback if theme formatting is unavailable.
  }
  await socket.sendMessage(from, { text }, { quoted: msg });
}

async function run(ctx) {
  const { socket, from, msg } = ctx;
  const info = getContextInfo(msg);
  const sender = normalizeJid(msg?.key?.participant || msg?.sender || msg?.key?.remoteJid);
  if (!socket || !from || !msg || !sender) return;

  const recipients = [];
  for (const jid of info.mentionedJid || []) {
    const normalized = normalizeJid(jid);
    if (normalized && !recipients.includes(normalized)) recipients.push(normalized);
  }

  const quotedSender = normalizeJid(info.participant);
  if (quotedSender && info.quotedMessage && !recipients.includes(quotedSender)) {
    recipients.push(quotedSender);
  }
  if (recipients.length === 0) recipients.push(sender);

  try {
    const response = await axios.get(IMAGE_API, {
      timeout: 15000,
      responseType: 'json',
      maxContentLength: 1024 * 1024
    });
    const imageUrl = response.data?.url;
    if (typeof imageUrl !== 'string') throw new Error('Pat image URL was not returned.');

    const parsedUrl = new URL(imageUrl);
    const allowedHost = parsedUrl.hostname === 'waifu.pics' || parsedUrl.hostname.endsWith('.waifu.pics');
    if (parsedUrl.protocol !== 'https:' || !allowedHost) {
      throw new Error('Pat image URL did not pass validation.');
    }

    const stickerBuffer = await sticker(null, imageUrl, makeDescription(sender, recipients), 'REDDRAGON');
    await socket.sendMessage(from, { sticker: stickerBuffer }, { quoted: msg });
  } catch (_) {
    await sendFailure(socket, from, msg);
  }
}

module.exports = {
  commands: ['pat', 'palmaditas', 'cariños', 'mimos', 'patt'],
  run
};
