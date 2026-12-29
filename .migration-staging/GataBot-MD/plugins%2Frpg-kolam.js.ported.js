'use strict';

// Resolve the project helper from either the normal plugins directory or this staging directory.
let redDragon;
try {
  ({ redDragon } = require('../lib/response-style'));
} catch (error) {
  ({ redDragon } = require('../../lib/response-style'));
}

const FISH = [
  ['Shark', 'hiu'],
  ['Fish', 'ikan'],
  ['Dory / surgeonfish', 'dory'],
  ['Orca / killer whale', 'orca'],
  ['Whale', 'paus'],
  ['Squid', 'cumi'],
  ['Octopus', 'gurita'],
  ['Pufferfish', 'buntal'],
  ['Shrimp', 'udang'],
  ['Dolphin', 'lumba'],
  ['Lobster', 'lobster'],
  ['Crab', 'kepiting']
];

const commands = ['picina', 'piscina', 'peces', 'kotak', 'kotakikan', 'kolam', 'kolamikan'];

async function run(ctx) {
  const { socket, from, msg } = ctx;
  // User inventory is intentionally read only from an explicit adapter-provided record.
  const userData = ctx.userData;
  let text;

  if (!userData || typeof userData !== 'object') {
    text = redDragon('Fish inventory unavailable', [
      'This command needs the player inventory in `ctx.userData`, which was not supplied by the current plugin context.'
    ], ctx.footer);
    return socket.sendMessage(from, { text }, { quoted: msg });
  }

  const fishCounts = FISH.map(([label, key]) => {
    const value = Number(userData[key]);
    const count = Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
    return { label, count };
  });
  const total = fishCounts.reduce((sum, fish) => sum + fish.count, 0);
  const playerName = typeof userData.name === 'string' && userData.name.trim()
    ? userData.name.trim()
    : 'Player';

  text = redDragon('Fish Pond — Inventory', [
    `Player: ${playerName}`,
    ...fishCounts.map(({ label, count }) => `${label}: ${count}`),
    `Total: ${total}`
  ], ctx.footer);

  return socket.sendMessage(from, { text }, { quoted: msg });
}

module.exports = { commands, async run(ctx) { return run(ctx); } };
