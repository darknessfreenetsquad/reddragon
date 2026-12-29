'use strict';

let redDragon;
try {
  ({ redDragon } = require('../lib/response-style'));
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
  // The staging tree is one directory deeper than the eventual plugins directory.
  ({ redDragon } = require('../../lib/response-style'));
}

const commands = ['setdesk', 'setdesc', 'newdesc', 'descripción', 'descripcion'];

async function run(ctx) {
  const {
    socket,
    from,
    msg,
    args = [],
    prefix = '.',
    footer = '',
    isGroup,
    isGroupAdmin,
    isBotAdmin
  } = ctx;

  const reply = async (title, lines) => {
    const text = redDragon(title, lines, footer);
    await socket.sendMessage(from, { text }, msg ? { quoted: msg } : undefined);
  };

  if (!isGroup) {
    await reply('Group only', ['This command can only be used in a group.']);
    return;
  }

  // Changing group metadata is restricted to group admins, and requires the bot to be an admin too.
  if (!isGroupAdmin) {
    await reply('Permission denied', ['Only group admins can change the group description.']);
    return;
  }

  if (!isBotAdmin) {
    await reply('Permission denied', ['The bot must be a group admin to change the description.']);
    return;
  }

  const description = args.join(' ').trim();
  if (!description) {
    await reply('Description required', [`Usage: ${prefix}setdesc <new description>`]);
    return;
  }

  try {
    await socket.groupUpdateDescription(from, description);
    await reply('Group description updated', ['The new description has been set.']);
  } catch (error) {
    await reply('Description update failed', ['WhatsApp could not update the group description. Check the text and try again.']);
  }
}

module.exports = { commands, run };
