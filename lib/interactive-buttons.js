'use strict';

// Keep the old helper API for plugins that still call it, but always send
// ordinary text. No native-flow, quick-reply, or legacy buttons are emitted.
async function sendQuickReplyButtons(socket, jid, options = {}) {
  const text = String(options.text || 'Choose an option:');
  await socket.sendMessage(jid, { text }, { quoted: options.quoted });
  return { method: 'text' };
}

module.exports = { sendQuickReplyButtons };
