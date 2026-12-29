'use strict';

const { redDragon } = require('../lib/response-style');

const commands = ['listas', 'list', 'lists'];

async function run(ctx) {
  const { socket, from, msg, prefix, footer } = ctx;
  const p = prefix || '.';
  const lines = [
    'USER LISTS',
    '',
    `Blocked callers: ${p}listablock`,
    `Warned users: ${p}listadv`,
    `Banned chats: ${p}chatsbaneados`,
    `Banned users: ${p}listbanuser`,
    `Premium users: ${p}listapremium`,
    `Relationship pairs: ${p}listaparejas`
  ];

  const text = redDragon('LIST MENU', lines, footer || '');
  await socket.sendMessage(from, { text }, { quoted: msg });
}

module.exports = { commands, run };
