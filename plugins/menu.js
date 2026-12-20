'use strict';

const { loadPlugins } = require('../plugin-loader');
const { getFooter } = require('../lib/theme');

const CATEGORIES = [
  { name: 'AI', commands: ['ai', 'chatgpt', 'gemini', 'gpt', 'imagine'] },
  { name: 'AUDIO-EDIT', commands: ['bass', 'deep', 'nightcore', 'reverse', 'slow', 'smooth', 'vaporwave'] },
  { name: 'CHANNEL', commands: ['channelid', 'newsletter', 'followchannel', 'unfollowchannel'] },
  { name: 'CODING', commands: ['github', 'npm', 'paste', 'repo', 'termux'] },
  { name: 'COMMUNITY', commands: ['groupinfo', 'tagall', 'tagme', 'poll', 'welcome'] },
  { name: 'CONVERTER', commands: ['sticker', 'toimage', 'toaudio', 'tovideo', 'to-doc', 'to-music', 'to-sticker', 'converter', 'converctor'] },
  { name: 'DEV', commands: ['alive', 'ping', 'stats', 'update', 'jid'] },
  { name: 'DOWNLOADER', commands: ['download', 'movie', 'movies', 'apk', 'apkinfo', 'apkdownload', 'clip', 'ytdl', 'ytvideo', 'ytaudio', 'ytsearch', 'ytv1', 'ytv2', 'fb', 'facebook', 'instagram', 'ig', 'tiktok', 'tt', 'twitter', 'tw'] },
  { name: 'EDUCATION', commands: ['bible', 'quran'] },
  { name: 'FUN', commands: ['joke', 'meme', 'roast', 'flirt', 'truth', 'dare', 'trivia', 'riddle', 'rps'] },
  { name: 'GROUP', commands: ['add', 'kick', 'kickall', 'promote', 'demote', 'groupstatus', 'gstatus', 'mute', 'open', 'adddescription', 'addstgroup', 'addstchannel'] },
  { name: 'IMAGE', commands: ['img', 'fullpp', 'fullppgroup', 'groupfullpp', 'resize', 'imgresize', 'waifu'] },
  { name: 'STALKER', commands: ['stalktiktok', 'stalkinstagram', 'stalkgithub'] },
  { name: 'STATUS', commands: ['status', 'statusview'] },
  { name: 'STICKER', commands: ['sticker', 's', 'take', 'steal'] },
  { name: 'SYSTEM', commands: ['mode', 'auto', 'setting', 'imagetheme', 'setimage', 'owner', 'sudo'] },
  { name: 'TOOLS', commands: ['weather', 'translate', 'define', 'wiki', 'currency', 'calc', 'calculator', 'time', 'worldtime', 'short', 'pair', 'country'] },
  { name: 'UPLOADER', commands: ['upload', 'tourl', 'geturl', 'uguu', 'paste'] },
  { name: 'UTILITY', commands: ['vv', 'viewonce', 'vo', 'once', 'rvo', 'profile', 'help'] },
  { name: 'WA-BUSINESS', commands: ['business', 'catalog', 'product', 'cart'] }
];

const HIDDEN = new Set(['menu', 'musicaudio', 'musicdoc', 'todoc', 'tomusic', 'tosticker', 'ttstalk', 'igstalk', 'githubstalk', 'imageblur']);

function getCategories() {
  const available = new Set(loadPlugins().keys());
  for (const name of HIDDEN) available.delete(name);
  const seen = new Set();
  const categories = CATEGORIES.map(category => ({
    name: category.name,
    commands: category.commands.filter(command => available.has(command) && !seen.has(command) && seen.add(command))
  })).filter(category => category.commands.length);
  const rest = [...available].filter(command => !seen.has(command)).sort();
  if (rest.length) categories.push({ name: 'OTHER', commands: rest });
  return categories;
}

function greeting() {
  const hour = Number(new Intl.DateTimeFormat('en-ZA', {
    timeZone: 'Africa/Johannesburg',
    hour: '2-digit',
    hour12: false
  }).format(new Date()));
  if (hour < 12) return 'ɢᴏᴏᴅ ᴍᴏʀɴɪɴɢ';
  if (hour < 17) return 'ɢᴏᴏᴅ ᴀꜰᴛᴇʀɴᴏᴏɴ';
  return 'ɢᴏᴏᴅ ᴇᴠᴇɴɪɴɢ';
}

async function sendBasicTextMenu(socket, jid, ctx) {
  const prefix = ctx.prefix || '.';
  const categories = getCategories();
  const count = categories.reduce((total, category) => total + category.commands.length, 0);
  const lines = [
    `👋 ${greeting()}${ctx.senderNumber ? ' @' + ctx.senderNumber : ''}`,
    '╭━━━〔 RED XMD MENU 〕━━━╮',
    `┃ 👑 Commands: ${count}`,
    `┃ 📦 Categories: ${categories.length}`,
    '╰━━━━━━━━━━━━━━━━━━━━━━╯',
    ''
  ];
  for (const category of categories) {
    lines.push('┏━〔 ' + category.name + ' 〕');
    lines.push(category.commands.map(command => prefix + command).join('  •  '));
    lines.push('');
  }
  lines.push('╭━━〔 QUICK LINKS 〕━━╮');
  lines.push('┃ Pair WhatsApp: https://panel.reddragonrsa.com/pair');
  lines.push('┃ Use ' + prefix + 'menu to show this command list.');
  lines.push('╰━━━━━━━━━━━━━━━━━━━━╯');
  lines.push('');
  lines.push(...getFooter(prefix));
  await socket.sendMessage(jid, {
    text: lines.join('\n'),
    contextInfo: ctx.sender ? { mentionedJid: [ctx.sender] } : undefined
  }, { quoted: ctx.msg });
}

module.exports = {
  commands: ['menu', 'help', 'list'],
  getCategories,
  async run(ctx) {
    return sendBasicTextMenu(ctx.socket, ctx.from, ctx);
  }
};
