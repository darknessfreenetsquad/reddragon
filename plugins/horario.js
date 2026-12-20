'use strict';

const moment = require('moment-timezone');
const { redDragon } = require('../lib/response-style');

const ZONES = [
  ['South Africa','Africa/Johannesburg'],['London','Europe/London'],['New York','America/New_York'],
  ['Los Angeles','America/Los_Angeles'],['Mexico City','America/Mexico_City'],['Lima','America/Lima'],
  ['Bogota','America/Bogota'],['Buenos Aires','America/Argentina/Buenos_Aires'],['Sao Paulo','America/Sao_Paulo'],
  ['Dubai','Asia/Dubai'],['Mumbai','Asia/Kolkata'],['Tokyo','Asia/Tokyo'],['Jakarta','Asia/Jakarta'],
  ['Sydney','Australia/Sydney']
];
module.exports = {
  commands: ['horario','worldtime','timezones'],
  async run(ctx) {
    const now = moment();
    const lines = ZONES.map(([name, zone]) => {
      const time = moment().tz(zone);
      return name.padEnd(15) + time.format('ddd DD MMM  HH:mm');
    });
    lines.push('', 'Server timezone: ' + Intl.DateTimeFormat().resolvedOptions().timeZone, 'Generated: ' + now.format('YYYY-MM-DD HH:mm:ss'));
    await ctx.socket.sendMessage(ctx.from, { text: redDragon('WORLD TIME ZONES', lines, ctx.footer) }, { quoted: ctx.msg });
  }
};
