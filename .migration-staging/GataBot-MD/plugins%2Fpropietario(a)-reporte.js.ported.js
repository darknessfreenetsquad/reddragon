'use strict';

const { redDragon } = require('../lib/response-style');

function getConfiguredOwnerJid(ctx) {
  const config = ctx.config || {};
  const candidate = config.ownerJid || config.ownerNumber || config.OWNER_JID ||
    config.OWNER_NUMBER || process.env.OWNER_NUMBER || '';
  const value = String(candidate).trim();
  if (!value) return '';
  if (value.endsWith('@s.whatsapp.net')) return value;

  const digits = value.replace(/\D/g, '');
  return digits ? `${digits}@s.whatsapp.net` : '';
}

module.exports = {
  commands: ['report', 'request', 'reporte', 'bugs', 'bug', 'report-owner', 'reportes', 'reportar'],

  async run(ctx) {
    const { socket, from, msg, args = [], footer = '' } = ctx;
    const report = args.join(' ').trim();

    if (!report) {
      await socket.sendMessage(from, {
        text: redDragon('REPORT', [
          'Describe the issue in at least 10 characters.',
          `Example: ${ctx.prefix || '.'}report The help command does not respond.`
        ], footer)
      }, { quoted: msg });
      return;
    }

    if (report.length < 10) {
      await socket.sendMessage(from, {
        text: redDragon('REPORT', ['Please provide at least 10 characters so the issue is clear.'], footer)
      }, { quoted: msg });
      return;
    }

    if (report.length > 1000) {
      await socket.sendMessage(from, {
        text: redDragon('REPORT', ['Reports are limited to 1,000 characters. Please shorten your message.'], footer)
      }, { quoted: msg });
      return;
    }

    const ownerJid = getConfiguredOwnerJid(ctx);
    if (!ownerJid) {
      await socket.sendMessage(from, {
        text: redDragon('REPORT', [
          'Report delivery is not configured. Ask the bot owner to set OWNER_NUMBER before using this command.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    const senderJid = msg?.key?.participant || msg?.key?.remoteJid || from;
    const senderNumber = String(senderJid || '').split('@')[0];
    const reportMessage = redDragon('USER REPORT', [
      `From: ${senderNumber ? `https://wa.me/${senderNumber}` : 'Unknown sender'}`,
      '',
      report
    ], footer);

    try {
      await socket.sendMessage(ownerJid, { text: reportMessage });
      await socket.sendMessage(from, {
        text: redDragon('REPORT SENT', ['Your report was delivered to the configured bot owner.'], footer)
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('REPORT NOT SENT', ['The report could not be delivered. Please try again later.'], footer)
      }, { quoted: msg });
    }
  }
};
