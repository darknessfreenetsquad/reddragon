'use strict';

const { redDragon } = require('../lib/response-style');

const ALLOWED_HOURS = new Set([1, 2, 3, 4, 5, 6, 7, 10, 12, 24]);
const timersBySocket = new WeakMap();

function timersFor(socket) {
  let timers = timersBySocket.get(socket);
  if (!timers) {
    timers = new Map();
    timersBySocket.set(socket, timers);
  }
  return timers;
}

function sendText(ctx, title, lines) {
  return ctx.socket.sendMessage(ctx.from, {
    text: redDragon(title, lines, ctx.footer)
  }, { quoted: ctx.msg });
}

module.exports = {
  commands: ['grouptime', 'gctime', 'grupotiempo'],

  async run(ctx) {
    const { socket, from, msg, args = [], footer } = ctx;
    const operation = String(args[0] || '').toLowerCase();
    const setting = {
      open: 'not_announcement',
      abrir: 'not_announcement',
      abierto: 'not_announcement',
      buka: 'not_announcement',
      on: 'not_announcement',
      '1': 'not_announcement',
      close: 'announcement',
      cerrar: 'announcement',
      cerrado: 'announcement',
      tutup: 'announcement',
      off: 'announcement',
      '0': 'announcement'
    }[operation];

    if (!ctx.isGroup) {
      await sendText(ctx, 'TIMED GROUP SETTINGS', ['Use this command inside a WhatsApp group.']);
      return;
    }

    if (!(ctx.isOwner || ctx.isGroupAdmin)) {
      await sendText(ctx, 'TIMED GROUP SETTINGS', ['Only a group admin or the bot owner can change group settings.']);
      return;
    }

    if (!ctx.isBotAdmin) {
      await sendText(ctx, 'TIMED GROUP SETTINGS', ['The bot must be a group admin to change group settings.']);
      return;
    }

    if (!setting) {
      await sendText(ctx, 'TIMED GROUP SETTINGS', [
        'Choose whether to open or close the group chat.',
        'Usage: .grouptime open|close [hours]',
        'Examples: .grouptime close 1  |  .grouptime open 2',
        'Supported durations: 1, 2, 3, 4, 5, 6, 7, 10, 12, or 24 hours.'
      ]);
      return;
    }

    const hoursText = args[1];
    const hours = hoursText === undefined ? null : Number(hoursText);
    if (hoursText !== undefined && (!Number.isInteger(hours) || !ALLOWED_HOURS.has(hours))) {
      await sendText(ctx, 'TIMED GROUP SETTINGS', [
        'Choose a supported whole-hour duration: 1, 2, 3, 4, 5, 6, 7, 10, 12, or 24.'
      ]);
      return;
    }

    try {
      await socket.groupSettingUpdate(from, setting);

      const timers = timersFor(socket);
      const previousTimer = timers.get(from);
      if (previousTimer) clearTimeout(previousTimer);
      timers.delete(from);

      const isClosed = setting === 'announcement';
      const state = isClosed ? 'closed' : 'open';
      const lines = [isClosed
        ? 'Only group admins can send messages now.'
        : 'All group participants can send messages now.'];

      if (hours !== null) {
        const restoreSetting = isClosed ? 'not_announcement' : 'announcement';
        const restoreState = isClosed ? 'opened' : 'closed';
        lines.push(`The group will be ${restoreState} again in ${hours} hour${hours === 1 ? '' : 's'}.`);

        const timer = setTimeout(async () => {
          if (timers.get(from) !== timer) return;
          timers.delete(from);
          try {
            await socket.groupSettingUpdate(from, restoreSetting);
            await socket.sendMessage(from, {
              text: redDragon('GROUP SETTING RESTORED', [`The group chat is ${restoreState} again.`], footer)
            });
          } catch (error) {
            console.error('[GROUPTIME] Scheduled group setting change failed:', error.message);
            try {
              await socket.sendMessage(from, {
                text: redDragon('GROUP SETTING RESTORE FAILED', [
                  'WhatsApp could not apply the scheduled group setting. Check the bot’s admin status and try again.'
                ], footer)
              });
            } catch (sendError) {
              console.error('[GROUPTIME] Could not report scheduled setting failure:', sendError.message);
            }
          }
        }, hours * 60 * 60 * 1000);
        timers.set(from, timer);
      }

      await socket.sendMessage(from, {
        text: redDragon(isClosed ? 'GROUP CLOSED' : 'GROUP OPENED', lines, footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[GROUPTIME] Group setting update failed:', error.message);
      await sendText(ctx, 'GROUP SETTING FAILED', [
        'WhatsApp could not change this group setting. Confirm that the bot is still a group admin and try again.'
      ]);
    }
  }
};
