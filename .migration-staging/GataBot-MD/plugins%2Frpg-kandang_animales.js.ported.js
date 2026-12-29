'use strict';

const { redDragon } = require('../lib/response-style');

const ANIMALS = [
  ['🐂', 'banteng', 'Bull'],
  ['🐅', 'harimau', 'Tiger'],
  ['🐘', 'gajah', 'Elephant'],
  ['🐐', 'kambing', 'Goat'],
  ['🐼', 'panda', 'Panda'],
  ['🐊', 'buaya', 'Crocodile'],
  ['🐃', 'kerbau', 'Water buffalo'],
  ['🐄', 'sapi', 'Cow'],
  ['🐒', 'monyet', 'Monkey'],
  ['🐗', 'babihutan', 'Wild boar'],
  ['🐖', 'babi', 'Pig'],
  ['🐓', 'ayam', 'Chicken']
];

function countOf(user, field) {
  const value = user?.[field];
  return value === null || value === undefined || value === '' ? '0' : String(value);
}

module.exports = {
  commands: ['kandang', 'animales', 'animals'],

  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    const sender = msg?.key?.participant || msg?.key?.remoteJid || from;
    const user = global.db?.data?.users?.[sender];
    const lines = [];

    if (!user) {
      lines.push('No saved animal inventory was found for your account.');
    } else {
      lines.push(...ANIMALS.map(([emoji, field, label]) =>
        `${emoji} ${label}: ${countOf(user, field)}`
      ));
      lines.push('', 'Animals available for cooking.');
    }

    await socket.sendMessage(from, {
      text: redDragon('ANIMAL PEN', lines, footer)
    }, { quoted: msg });
  }
};
