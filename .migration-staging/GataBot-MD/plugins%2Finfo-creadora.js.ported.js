'use strict';

const settings = require('../../settings');
const { redDragon } = require('../../lib/response-style');

function escapeVCard(value) {
  return String(value || 'Red Dragon')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

module.exports = {
  commands: ['creator', 'contacts'],

  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    const botName = String(settings.botName || 'Red Mini');
    const ownerName = String(settings.botOwner || 'Red Dragon');
    const ownerNumber = String(settings.ownerNumber || '').replace(/\D/g, '');

    if (!ownerNumber) {
      await socket.sendMessage(from, {
        text: redDragon('CREATOR CONTACT', [
          `Bot: ${botName}`,
          `Creator: ${ownerName}`,
          'No owner contact number is configured for this deployment.'
        ], footer)
      }, { quoted: msg });
      return;
    }

    const displayName = escapeVCard(ownerName);
    const vcard = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${displayName}`,
      `TEL;type=CELL;type=VOICE;waid=${ownerNumber}:+${ownerNumber}`,
      'END:VCARD'
    ].join('\n');

    await socket.sendMessage(from, {
      text: redDragon('CREATOR CONTACT', [
        `Bot: ${botName}`,
        `Creator: ${ownerName}`,
        'Configured owner contact card:'
      ], footer)
    }, { quoted: msg });

    await socket.sendMessage(from, {
      contacts: {
        displayName: ownerName,
        contacts: [{ displayName: ownerName, vcard }]
      }
    }, { quoted: msg });
  }
};
