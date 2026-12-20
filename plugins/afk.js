'use strict';

const { redDragon } = require('../lib/response-style');
const states = new WeakMap();

function getState(socket) {
  if (!states.has(socket)) states.set(socket, new Map());
  return states.get(socket);
}

module.exports = {
  commands: ['afk'],
  async run(ctx) {
    const { socket, from, msg, args, sender, footer } = ctx;
    const users = getState(socket);
    const reason = args.join(' ').trim();
    if (['off', 'back', 'return'].includes(String(args[0] || '').toLowerCase())) {
      const previous = users.get(sender);
      users.delete(sender);
      await socket.sendMessage(from, {
        text: redDragon('AFK MODE', [previous ? 'Welcome back! Your AFK status has been cleared.' : 'You are not marked as AFK.'], footer)
      }, { quoted: msg });
      return;
    }
    if (!reason) {
      await socket.sendMessage(from, {
        text: redDragon('AFK MODE', ['Tell people why you are away.', 'Example: .afk I am studying', 'Return with: .afk off'], footer)
      }, { quoted: msg });
      return;
    }
    users.set(sender, { reason: reason.slice(0, 300), since: Date.now() });
    await socket.sendMessage(from, {
      text: redDragon('AFK MODE', ['AFK status enabled.', 'Reason: ' + reason.slice(0, 300), 'Use .afk off when you return.'], footer)
    }, { quoted: msg });
  },
  async onMessage(socket, msg, body, sender, fromMe) {
    if (!body || fromMe || !sender || /^\\.afk(?:\\s|$)/i.test(body.trim())) return;
    const users = getState(socket);
    const own = users.get(sender);
    if (own) {
      users.delete(sender);
      await socket.sendMessage(msg.key.remoteJid, {
        text: redDragon('WELCOME BACK', ['Your AFK status has been cleared automatically.'], 'RED XMD')
      }, { quoted: msg }).catch(() => {});
    }
    const mentions = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
    const targets = new Set(mentions);
    const chat = msg.key.remoteJid;
    if (chat.endsWith('@s.whatsapp.net')) targets.add(chat);
    for (const target of targets) {
      const entry = users.get(target);
      if (!entry || target === sender) continue;
      const elapsed = Math.max(1, Math.floor((Date.now() - entry.since) / 60000));
      await socket.sendMessage(chat, {
        text: redDragon('USER IS AWAY', [
          '@' + target.split('@')[0] + ' is currently away.',
          'Reason: ' + entry.reason,
          'Away for: ' + elapsed + ' minute(s).'
        ], 'RED XMD'),
        mentions: [target]
      }, { quoted: msg }).catch(() => {});
    }
  }
};
