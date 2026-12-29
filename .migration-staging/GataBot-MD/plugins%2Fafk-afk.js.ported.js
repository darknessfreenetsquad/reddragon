'use strict';

const { redDragon } = require('../lib/response-style');

function getQuotedText(msg) {
  const quoted = msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage;
  return quoted?.conversation
    || quoted?.extendedTextMessage?.text
    || quoted?.imageMessage?.caption
    || quoted?.videoMessage?.caption
    || quoted?.documentMessage?.caption
    || '';
}

module.exports = {
  commands: ['afk'],
  async run(ctx) {
    const { socket, from, msg, args = [], prefix = '.', footer, getUserConfig, setUserConfig } = ctx;
    let reason = args.length ? args.join(' ') : getQuotedText(msg);
    reason = String(reason || '').trim();

    if (!reason) {
      await socket.sendMessage(from, {
        text: redDragon('AFK', [`Provide a reason: ${prefix}afk <reason>, or quote a message.`, footer], footer)
      }, { quoted: msg });
      return;
    }

    if (reason.length < 10) {
      await socket.sendMessage(from, {
        text: redDragon('AFK', ['Your AFK reason must be at least 10 characters long.'], footer)
      }, { quoted: msg });
      return;
    }

    const sender = msg?.key?.participant || msg?.key?.remoteJid;
    if (!sender) {
      await socket.sendMessage(from, {
        text: redDragon('AFK', ['Could not identify your WhatsApp account.'], footer)
      }, { quoted: msg });
      return;
    }

    if (typeof getUserConfig !== 'function' || typeof setUserConfig !== 'function') {
      await socket.sendMessage(from, {
        text: redDragon('AFK', ['AFK status cannot be saved because user-config storage is unavailable.'], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const current = await getUserConfig() || {};
      await setUserConfig({ ...current, AFK_AT: Date.now(), AFK_REASON: reason });
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('AFK', ['Unable to save your AFK status. Please try again later.'], footer)
      }, { quoted: msg });
      return;
    }

    const number = sender.split('@')[0].split(':')[0];
    await socket.sendMessage(from, {
      text: redDragon('AFK', [`@\u200b${number} is now marked as away.`, `Reason: ${reason}`], footer),
      mentions: [sender]
    }, { quoted: msg });
  }
};
