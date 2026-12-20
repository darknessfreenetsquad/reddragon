'use strict';

const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['getbio','get-bio'],
  async run(ctx) {
    const { socket, from, msg, sender, mentionedJid = [], quotedSender, text = '', footer } = ctx;
    const target = mentionedJid[0] || quotedSender || sender;
    if (typeof socket.fetchStatus !== 'function') {
      await socket.sendMessage(from, { text: redDragon('GET BIO', ['This Baileys connection does not expose fetchStatus, so WhatsApp status lookup is unavailable.'], footer) }, { quoted: msg });
      return;
    }
    try {
      const result = await socket.fetchStatus(target);
      const entries = Array.isArray(result) ? result : result ? [result] : [];
      if (!entries.length) throw new Error('No public status information was returned. The user may have hidden their About information.');
      const lines = entries.slice(0,5).map(item => {
        const updated = item.setAt ? new Date(item.setAt).toLocaleString() : 'Not available';
        return 'User: ' + String(item.user || target).split('@')[0] + '\nAbout: ' + (item.status || 'No public About text') + '\nUpdated: ' + updated;
      });
      await socket.sendMessage(from, { text: redDragon('WHATSAPP ABOUT', lines, footer) }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('GET BIO ERROR', [error.message || 'WhatsApp did not return this user’s About information.'], footer) }, { quoted: msg });
    }
  }
};
