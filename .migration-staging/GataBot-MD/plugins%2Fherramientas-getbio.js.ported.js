'use strict';

const { redDragon } = require('../lib/response-style');

function getContextInfo(msg) {
  const content = msg?.message || {};
  return content.extendedTextMessage?.contextInfo ||
    content.imageMessage?.contextInfo ||
    content.videoMessage?.contextInfo ||
    content.documentMessage?.contextInfo ||
    content.audioMessage?.contextInfo ||
    content.stickerMessage?.contextInfo ||
    content.ephemeralMessage?.message?.extendedTextMessage?.contextInfo ||
    {};
}

function formatDate(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

function formatStatusRecord(record, fallbackJid) {
  const data = record?.status && typeof record.status === 'object'
    ? record.status
    : record || {};
  const jid = record?.user || record?.id || fallbackJid || '';
  const statusText = typeof data.status === 'string' ? data.status : '';
  const updatedAt = formatDate(data.setAt || record?.setAt);

  return [
    `*User:* ${String(jid).split('@')[0]}`,
    `*Status:* ${statusText}`,
    `*Last updated:* ${updatedAt}`
  ].join('\n');
}

module.exports = {
  commands: ['getbio', 'gebio'],

  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    const contextInfo = getContextInfo(msg);
    const targetJid = contextInfo.mentionedJid?.[0] ||
      (contextInfo.quotedMessage ? contextInfo.participant : null) ||
      msg?.key?.participant ||
      msg?.key?.remoteJid ||
      from;

    try {
      if (!targetJid || !socket?.fetchStatus) {
        throw new Error('Status lookup is not available for this connection.');
      }

      // Current Baileys returns USync entries with an id and nested status data.
      // The fallback also tolerates older wrappers that returned user/status fields.
      const result = await socket.fetchStatus(targetJid);
      const records = Array.isArray(result) ? result : result ? [result] : [];
      const lines = records.length
        ? records.map(record => formatStatusRecord(record, targetJid)).join('\n\n').split('\n')
        : ['No status information was returned for that user.'];

      await socket.sendMessage(from, {
        text: redDragon('USER STATUS', lines, footer)
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('USER STATUS ERROR', [error.message || 'Unable to retrieve this status.'], footer)
      }, { quoted: msg });
    }
  }
};
