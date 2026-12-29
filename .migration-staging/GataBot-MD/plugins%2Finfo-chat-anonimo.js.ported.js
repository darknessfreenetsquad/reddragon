'use strict';

const { redDragon } = require('../lib/response-style');

const commands = [
  'anonimochat',
  'chatanonimo',
  'chatanónimo',
  'anónimochat',
  'anonimoch'
];

async function run(ctx) {
  const { socket, from, msg, prefix = '.' } = ctx;
  const instructions = [
    'Anonymous chat works only in a private chat with the bot.',
    '',
    'It is intended to connect two people through the bot so they can message without directly seeing each other’s phone number or profile details.',
    '',
    'To use it, open a private chat with the bot and send:',
    `*${prefix}start*`,
    '',
    'Wait for another person to use the same command to be paired. Leaving the session active may give you more opportunities to connect.',
    '',
    'To leave an anonymous chat, send:',
    `*${prefix}leave*`,
    '',
    'Use this feature responsibly. This command only displays these instructions; pairing and relay behavior depend on separate bot functionality being available.'
  ];

  const text = redDragon('Anonymous chat', instructions);
  await socket.sendMessage(from, { text }, msg ? { quoted: msg } : {});
}

module.exports = { commands, run };
