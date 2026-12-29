'use strict';

// Intended for installation in the target project's plugins/ directory.
const { redDragon } = require('../lib/response-style');

async function run(ctx = {}) {
  const {
    socket,
    from,
    msg,
    args,
    prefix = '.',
    footer = '',
    isOwner = false
  } = ctx;

  const send = async (title, lines) => {
    const text = redDragon(title, lines, footer);
    await socket.sendMessage(from, { text }, msg ? { quoted: msg } : undefined);
  };

  if (!isOwner) {
    await send('Owner Only', ['Only the bot owner can change the bot profile name.']);
    return;
  }

  const name = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
  if (!name) {
    await send('Missing Name', [`Usage: ${prefix}setbotname <name>`]);
    return;
  }

  if (!socket || typeof socket.updateProfileName !== 'function') {
    await send('Unavailable', ['This connection does not support profile-name updates.']);
    return;
  }

  try {
    await socket.updateProfileName(name);
    await send('Profile Name Updated', [`New name: ${name}`]);
  } catch (error) {
    console.error('[setbotname] Failed to update the bot profile name:', error);
    await send('Update Failed', ['The bot profile name could not be updated.']);
  }
}

module.exports = {
  commands: ['setbotname'],
  async run(ctx) {
    return run(ctx);
  }
};
