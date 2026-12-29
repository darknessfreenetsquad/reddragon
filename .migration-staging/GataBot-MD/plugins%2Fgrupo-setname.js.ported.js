'use strict';

const { redDragon } = require('../lib/response-style');

const commands = ['setname', 'newnombre', 'nuevonombre'];

async function run(ctx) {
  const {
    socket,
    from,
    msg,
    args = [],
    prefix = '.',
    footer = '',
    isOwner = false,
    isGroup = false,
    isGroupAdmin = false,
    isBotAdmin = false
  } = ctx;

  const sendReply = async (title, lines = []) => {
    const text = redDragon(title, lines, footer);
    await socket.sendMessage(from, { text }, { quoted: msg });
  };

  if (!isGroup) {
    return sendReply('Group only', ['This command can only be used in a group.']);
  }

  // Renaming a group is an administrative action. Retain the source's
  // requirement that the bot account itself is also a group administrator.
  if (!isOwner && !isGroupAdmin) {
    return sendReply('Permission denied', ['Only a group administrator can change the group name.']);
  }

  if (!isBotAdmin) {
    return sendReply('Bot needs admin', ['Promote the bot to a group administrator before changing the group name.']);
  }

  const newSubject = args.join(' ').trim();
  if (!newSubject) {
    return sendReply('Missing group name', [`Usage: ${prefix}setname <new name>`]);
  }

  try {
    await socket.groupUpdateSubject(from, newSubject);
    return sendReply('Group name updated', [`New name: ${newSubject}`]);
  } catch (error) {
    return sendReply('Could not update group name', ['Check the group permissions and try again.']);
  }
}

module.exports = { commands, run };
