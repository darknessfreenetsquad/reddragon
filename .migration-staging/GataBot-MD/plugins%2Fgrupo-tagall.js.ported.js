'use strict';

const commands = ['tagall', 'invocar', 'todos', 'invocacion', 'invocación'];

async function run(ctx) {
  const {
    socket,
    from,
    msg,
    args = [],
    isOwner,
    isGroup,
    isGroupAdmin,
    isBotAdmin,
    groupMetadata,
    footer,
  } = ctx;

  if (!isGroup) {
    return socket.sendMessage(from, { text: 'This command can only be used in a group.' }, { quoted: msg });
  }

  if (!(isOwner || isGroupAdmin)) {
    return socket.sendMessage(from, { text: 'Only a group admin or bot owner can mention everyone.' }, { quoted: msg });
  }

  if (!isBotAdmin) {
    return socket.sendMessage(from, { text: 'The bot must be a group admin to use this command.' }, { quoted: msg });
  }

  const participants = Array.isArray(groupMetadata && groupMetadata.participants)
    ? groupMetadata.participants
    : [];
  const mentions = participants
    .map((participant) => participant.id || participant.jid)
    .filter((jid) => typeof jid === 'string' && jid.includes('@'));

  if (mentions.length === 0) {
    return socket.sendMessage(from, { text: 'I could not find any group members to mention.' }, { quoted: msg });
  }

  const message = args.join(' ').trim();
  const lines = [
    '╭━〔 *GROUP ANNOUNCEMENT* 〕━⬣',
    '',
    `ღ ${message}`.trimEnd(),
    '',
    ...mentions.map((jid) => `┃⊹ @${jid.split('@')[0]}`),
    '┃',
    `┃ ${footer || 'REDDRAGON'}`,
    '╰━━━━━[ *REDDRAGON* ]━━━━━⬣',
  ];

  return socket.sendMessage(
    from,
    { text: lines.join('\n'), mentions },
    { quoted: msg },
  );
}

module.exports = { commands, run };
