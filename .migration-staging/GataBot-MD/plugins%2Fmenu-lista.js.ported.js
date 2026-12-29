'use strict';

// English adaptation of the GataBot menu. The original `menu` and `help`
// aliases collide with the target menu plugin, so this staged port uses `menu2`.
const { redDragon } = require('../lib/response-style');

const commands = ['menu2'];

function formatUptime(milliseconds) {
  const totalSeconds = Math.floor(milliseconds / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds]
    .map(value => String(value).padStart(2, '0'))
    .join(':');
}

async function run(ctx) {
  const {
    socket,
    from,
    msg,
    prefix = '.',
    footer = ''
  } = ctx || {};

  if (!socket || !from) return;

  const safePrefix = String(prefix || '.');
  const generatedAt = new Intl.DateTimeFormat('en-ZA', {
    timeZone: 'Africa/Johannesburg',
    dateStyle: 'full',
    timeStyle: 'short'
  }).format(new Date());

  // These destinations reproduce the source menu's navigation intent. Some
  // legacy destination commands may require optional plugins in the target bot.
  const lines = [
    `Generated: ${generatedAt}`,
    `Uptime: ${formatUptime(process.uptime() * 1000)}`,
    '',
    '*Quick links*',
    `Official accounts: ${safePrefix}cuentasgb`,
    `Groups and channels: ${safePrefix}grupos`,
    `Support the project: ${safePrefix}donar`,
    `Pair as a bot (code): ${safePrefix}serbot --code`,
    `Pair as a bot (QR): ${safePrefix}serbot`,
    `Ping: ${safePrefix}ping`,
    `Bot status: ${safePrefix}estado`,
    `Full command list: ${safePrefix}allmenu`,
    '',
    '*Menu sections*',
    `Information: ${safePrefix}infomenu`,
    `Games: ${safePrefix}juegosmenu`,
    `Downloads: ${safePrefix}descargasmenu`,
    `Group tools: ${safePrefix}grupomenu`,
    `Stickers: ${safePrefix}stickermenu`,
    `Utilities: ${safePrefix}herramientasmenu`,
    `Random: ${safePrefix}randommenu`,
    `Converters: ${safePrefix}convertidormenu`,
    `Search: ${safePrefix}buscarmenu`,
    `Audio effects: ${safePrefix}audioefectomenu`,
    `Mature content: ${safePrefix}menu18`,
    `Role-playing: ${safePrefix}rpgmenu`,
    `Makers: ${safePrefix}makermenu`,
    `Logos: ${safePrefix}menulogos2`,
    `Owner tools: ${safePrefix}ownermenu`,
    '',
    `Audio menu: ${safePrefix}menuaudio`,
    `For other commands, use ${safePrefix}help.`
  ];

  const text = redDragon('Command menu', lines, footer);
  await socket.sendMessage(from, { text }, msg ? { quoted: msg } : {});
}

module.exports = { commands, async run(ctx) { return run(ctx); } };
