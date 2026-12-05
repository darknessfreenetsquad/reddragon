'use strict';

const { redDragon } = require('../lib/response-style');

function parseDate(input) {
  const value = String(input || '').trim();
  let year, month, day;
  let match = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (match) [, year, month, day] = match.map(Number);
  else {
    match = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (!match) return null;
    [, day, month, year] = match.map(Number);
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date;
}

module.exports = {
  commands: ['age', 'agecalculator', 'calcage'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const birth = parseDate(args.join(' '));
    if (!birth) {
      await socket.sendMessage(from, {
        text: redDragon('AGE CALCULATOR', [
          'Enter your date of birth as DD/MM/YYYY or YYYY-MM-DD.',
          'Example: .age 24/08/2000'
        ], footer)
      }, { quoted: msg });
      return;
    }

    const today = new Date();
    const now = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
    if (birth > now) {
      await socket.sendMessage(from, { text: redDragon('AGE CALCULATOR', ['Date of birth cannot be in the future.'], footer) }, { quoted: msg });
      return;
    }

    let years = now.getUTCFullYear() - birth.getUTCFullYear();
    let months = now.getUTCMonth() - birth.getUTCMonth();
    let days = now.getUTCDate() - birth.getUTCDate();
    if (days < 0) {
      months--;
      days += new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)).getUTCDate();
    }
    if (months < 0) { years--; months += 12; }

    const totalDays = Math.floor((now - birth) / 86400000);
    const totalWeeks = Math.floor(totalDays / 7);
    await socket.sendMessage(from, {
      text: redDragon('AGE CALCULATOR', [
        `Age: ${years} years, ${months} months, ${days} days`,
        `Total months: ${years * 12 + months}`,
        `Total weeks: ${totalWeeks.toLocaleString('en-ZA')}`,
        `Total days: ${totalDays.toLocaleString('en-ZA')}`,
        'Calculated locally by RedDragon'
      ], footer)
    }, { quoted: msg });
  }
};
