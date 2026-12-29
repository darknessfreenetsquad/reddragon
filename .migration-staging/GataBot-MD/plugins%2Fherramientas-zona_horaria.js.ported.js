'use strict';

const moment = require('moment-timezone');
const { redDragon } = require('../../lib/response-style');

const CLOCKS = [
  ['Peru', 'America/Lima'],
  ['Mexico', 'America/Mexico_City'],
  ['Bolivia', 'America/La_Paz'],
  ['Chile', 'America/Santiago'],
  ['Argentina', 'America/Argentina/Buenos_Aires'],
  ['Colombia', 'America/Bogota'],
  ['Ecuador', 'America/Guayaquil'],
  ['Costa Rica', 'America/Costa_Rica'],
  ['Cuba', 'America/Havana'],
  ['Guatemala', 'America/Guatemala'],
  ['Honduras', 'America/Tegucigalpa'],
  ['Nicaragua', 'America/Managua'],
  ['Panama', 'America/Panama'],
  ['Uruguay', 'America/Montevideo'],
  ['Venezuela', 'America/Caracas'],
  ['Paraguay', 'America/Asuncion'],
  ['New York', 'America/New_York'],
  ['Indonesia (Jakarta)', 'Asia/Jakarta'],
  ['Brazil (Sao Paulo)', 'America/Sao_Paulo'],
  ['Equatorial Guinea', 'Africa/Malabo']
];

module.exports = {
  commands: ['horario'],

  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    const lines = CLOCKS.map(([label, zone]) =>
      `${label.padEnd(22)} ${moment().tz(zone).format('DD/MM HH:mm')}`
    );

    const serverZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const serverTime = moment().tz(serverZone).format('DD/MM/YY HH:mm:ss');
    lines.push('', `Server timezone: ${serverZone}`, `Server time: ${serverTime}`);

    await socket.sendMessage(from, {
      text: redDragon('WORLD TIME', lines, footer)
    }, { quoted: msg });
  }
};
