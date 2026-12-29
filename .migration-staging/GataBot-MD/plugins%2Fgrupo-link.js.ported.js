'use strict';

const { redDragon } = require('../lib/response-style');

// The source accepted enlace, link, linkgroup, and the typo linkgoup.
// Use a numbered alias here because this project already has a group-link plugin.
const commands = ['linkgroup2'];

async function run(ctx) {
  const {
    socket,
    from,
    msg,
    prefix,
    footer
  } = ctx;

  const reply = async (title, lines) => {
    await socket.sendMessage(
      from,
      { text: redDragon(title, lines, footer || '') },
      { quoted: msg }
    );
  };

  if (!ctx.isGroup) {
    await reply('Group only', ['This command can only be used in a group.']);
    return;
  }

  if (!ctx.isBotAdmin) {
    await reply('Bot admin required', ['The bot must be a group admin to retrieve the invite link.']);
    return;
  }

  try {
    const inviteCode = await socket.groupInviteCode(from);
    const inviteLink = `https://chat.whatsapp.com/${inviteCode}`;
    await reply('Group invite link', [inviteLink]);
  } catch (error) {
    await reply('Unable to retrieve link', [
      `I couldn't retrieve the group invite link. Try again later or contact an administrator with ${prefix || '.'}report.`
    ]);
  }
}

module.exports = { commands, run };
