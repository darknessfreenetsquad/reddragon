'use strict';

let redDragon;
for (const helperPath of ['../lib/response-style', '../../lib/response-style']) {
  try {
    ({ redDragon } = require(helperPath));
    break;
  } catch {}
}

function styledMessage(title, line, prefix, footer) {
  if (typeof redDragon === 'function') {
    return redDragon(title, [line], footer);
  }

  return [`*${title}*`, line, footer].filter(Boolean).join('\n');
}

module.exports = {
  commands: ['salir', 'leavegc', 'salirdelgrupo'],

  async run(ctx) {
    const {
      socket,
      from,
      args = [],
      prefix = '.',
      footer = '',
      isOwner,
      isGroup
    } = ctx || {};

    if (isOwner !== true) {
      return;
    }

    if (isGroup !== true) {
      return;
    }

    if (!socket || typeof socket.sendMessage !== 'function' || typeof socket.groupLeave !== 'function') {
      throw new Error('The Baileys socket does not support group messaging and leaving.');
    }

    const requestedTarget = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
    const target = requestedTarget || String(from || '').trim();

    if (!target || !target.endsWith('@g.us') || /\s/.test(target)) {
      await socket.sendMessage(from, {
        text: styledMessage(
          'Invalid group',
          'Provide a valid group ID ending in @g.us, or run the command in the group to leave.',
          prefix,
          footer
        )
      });
      return;
    }

    try {
      await socket.sendMessage(target, {
        text: styledMessage('Leaving group', 'The bot is leaving this group now.', prefix, footer)
      });
      await socket.groupLeave(target);
    } catch (error) {
      try {
        await socket.sendMessage(from, {
          text: styledMessage(
            'Could not leave group',
            'The leave operation failed. Check that the bot is still a member and try again.',
            prefix,
            footer
          )
        });
      } catch {}

      throw error;
    }
  }
};
