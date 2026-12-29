'use strict';

const { redDragon } = require('../lib/response-style');

const MAX_WILDCARDS = 1;
const MAX_LOOKUPS = 10;

module.exports = {
  commands: ['nowa'],

  async run(ctx) {
    const { socket, from, msg, args = [], isOwner, isGroup, footer } = ctx;

    const reply = async (title, lines) => {
      const text = redDragon(title, lines, footer || '');
      return socket.sendMessage(from, { text }, { quoted: msg });
    };

    if (!isOwner) {
      return reply('Owner only', ['This phone-number lookup is restricted to the bot owner.']);
    }

    if (isGroup) {
      return reply('Private chat required', ['Run this command in a private chat to avoid exposing lookup results in a group.']);
    }

    const pattern = args.join('').replace(/[\s()-]/g, '');
    const wildcards = (pattern.match(/x/gi) || []).length;
    const literalDigits = pattern.replace(/\D/g, '').length;

    if (!pattern || wildcards !== MAX_WILDCARDS || !/^\+?\d*x\d*$/i.test(pattern)) {
      return reply('WhatsApp registration lookup', [
        'Usage: nowa <phone-number-with-one-x>',
        'Example: nowa 521999340434x',
        'Use exactly one x to represent one digit.'
      ]);
    }

    if (literalDigits < 6 || literalDigits + MAX_WILDCARDS > 15) {
      return reply('Invalid phone-number pattern', [
        'The completed number must contain 7–15 digits, excluding an optional leading plus sign.'
      ]);
    }

    const numbers = Array.from({ length: MAX_LOOKUPS }, (_, digit) =>
      pattern.replace(/x/i, String(digit)).replace(/^\+/, '')
    );

    const results = [];
    for (const number of numbers) {
      const jid = `${number}@s.whatsapp.net`;
      try {
        const response = await socket.onWhatsApp(jid);
        const entry = Array.isArray(response)
          ? response.find(item => item && item.jid === jid) || response[0]
          : response;

        results.push({ number, state: entry && entry.exists ? 'Registered' : 'Not registered' });
      } catch {
        results.push({ number, state: 'Lookup unavailable' });
      }
    }

    const lines = [
      `Checked ${results.length} candidates (maximum ${MAX_LOOKUPS}).`,
      ...results.map(result => `${result.number}: ${result.state}`),
      'Only registration availability is checked; profile status is not requested.'
    ];

    return reply('WhatsApp registration lookup', lines);
  }
};
