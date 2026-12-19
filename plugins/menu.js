'use strict';

const { loadPlugins } = require('../plugin-loader');
const { getHeader, getFooter } = require('../lib/theme');
const { getImageUrl, getActiveImageTheme } = require('../lib/image-themes');

const CATEGORIES = [
  { name: 'AI', commands: ['ai', 'chatgpt', 'gemini', 'gpt', 'imagine'] },
  { name: 'AUDIO-EDIT', commands: ['bass', 'deep', 'nightcore', 'reverse', 'slow', 'smooth', 'vaporwave'] },
  { name: 'CHANNEL', commands: ['channelid', 'newsletter', 'followchannel', 'unfollowchannel'] },
  { name: 'CODING', commands: ['github', 'npm', 'paste', 'repo', 'termux'] },
  { name: 'COMMUNITY', commands: ['groupinfo', 'tagall', 'tagme', 'poll', 'welcome'] },
  { name: 'CONVERTER', commands: ['sticker', 'toimage', 'toaudio', 'tovideo', 'tourl', 'to-doc', 'to-music', 'to-sticker', 'converter', 'converctor'] },
  { name: 'DEV', commands: ['alive', 'ping', 'stats', 'update', 'jid'] },
  { name: 'DOWNLOADER', commands: ['download', 'movie', 'movies', 'clip', 'ytdl', 'ytvideo', 'ytaudio', 'ytsearch', 'ytv1', 'ytv2', 'fb', 'facebook', 'instagram', 'ig', 'tiktok', 'tt', 'twitter', 'tw'] },
  { name: 'EDUCATION', commands: ['bible', 'quran'] },
  { name: 'FUN', commands: ['joke', 'meme', 'roast', 'flirt', 'truth', 'dare', 'trivia', 'riddle', 'rps'] },
  { name: 'GROUP', commands: ['add', 'kick', 'kickall', 'promote', 'demote', 'groupstatus', 'mute', 'open', 'adddescription', 'addstgroup', 'addstchannel'] },
  { name: 'IMAGE', commands: ['img', 'fullpp', 'fullppgroup', 'groupfullpp', 'resize', 'imgresize', 'waifu'] },
  { name: 'STALKER', commands: ['stalktiktok', 'stalkinstagram', 'stalkgithub'] },
  { name: 'STATUS', commands: ['status', 'statusview'] },
  { name: 'STICKER', commands: ['sticker', 's', 'take', 'steal'] },
  { name: 'SYSTEM', commands: ['mode', 'setting', 'button', 'imagetheme', 'setimage', 'owner', 'sudo'] },
  { name: 'TOOLS', commands: ['weather', 'translate', 'define', 'wiki', 'currency', 'calc', 'calculator', 'time', 'worldtime', 'short', 'pair', 'country'] },
  { name: 'UPLOADER', commands: ['upload', 'tourl', 'to-url', 'paste'] },
  { name: 'UTILITY', commands: ['vv', 'viewonce', 'vo', 'once', 'rvo', 'profile', 'help'] },
  { name: 'WA-BUSINESS', commands: ['business', 'catalog', 'product', 'cart'] }
];

const HIDDEN = new Set(['menu', 'musicaudio', 'musicdoc', 'to-url', 'todoc', 'tomusic', 'tosticker', 'ttstalk', 'igstalk', 'githubstalk', 'imageblur']);
const PAGE_SIZE = 10;

function getAvailable() {
  const names = new Set(loadPlugins().keys());
  HIDDEN.forEach(name => names.delete(name));
  return names;
}

function getCategories() {
  const available = getAvailable();
  const seen = new Set();
  const categories = CATEGORIES.map(category => ({
    name: category.name,
    commands: category.commands.filter(command => available.has(command) && !seen.has(command) && seen.add(command))
  })).filter(category => category.commands.length);
  const rest = [...available].filter(command => !seen.has(command)).sort();
  if (rest.length) categories.push({ name: 'OTHER', commands: rest });
  return categories;
}

function categoryPage(page = 1) {
  const all = getCategories();
  const totalPages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  const current = Math.min(Math.max(1, page), totalPages);
  return { categories: all.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE), page: current, totalPages };
}

async function sendCategoryList(socket, jid, ctx, page = 1) {
  const data = categoryPage(page);
  const rows = data.categories.map(category => ({
    title: category.name,
    description: 'There are ' + category.commands.length + ' commands',
    rowId: (ctx.prefix || '.') + 'menu category ' + encodeURIComponent(category.name)
  }));
  if (data.page < data.totalPages) rows.push({
    title: 'NEXT PAGE →',
    description: 'More command categories',
    rowId: (ctx.prefix || '.') + 'menu page ' + (data.page + 1)
  });
  const theme = getActiveImageTheme()?.name || 'RedDragon';
  const text = ['RED XMD', '🎨 IMAGE THEME: ' + theme, 'Choose a command category below.'].join('\n');
  await socket.sendMessage(jid, {
    text,
    footer: '© ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs',
    title: 'Next Page',
    buttonText: 'Select',
    sections: [{ title: 'COMMAND CATEGORIES', rows }]
  }, { quoted: ctx.msg });
  await socket.sendMessage(jid, { text: 'Quick actions: Pair WhatsApp or return to Menu.' }, { quoted: ctx.msg });
}

async function sendCommandList(socket, jid, ctx, categoryName) {
  const category = getCategories().find(item => item.name.toLowerCase() === categoryName.toLowerCase());
  if (!category) return sendCategoryList(socket, jid, ctx, 1);
  const rows = category.commands.slice(0, 10).map(command => ({
    title: ctx.prefix + command,
    description: 'Run command',
    rowId: ctx.prefix + command
  }));
  rows.push({ title: '← BACK TO CATEGORIES', description: 'Return to menu', rowId: ctx.prefix + 'menu' });
  await socket.sendMessage(jid, {
    text: 'Category: ' + category.name + '\nSelect a command to run.',
    footer: 'RED XMD • ' + category.commands.length + ' commands',
    title: category.name,
    buttonText: 'Select',
    sections: [{ title: category.name, rows }]
  }, { quoted: ctx.msg });
  await socket.sendMessage(jid, { text: 'Quick actions: Pair WhatsApp or return to Menu.' }, { quoted: ctx.msg });
}

module.exports = {
  commands: ['menu', 'help'],
  getCategories,
  async run(ctx) {
    const { socket, from, args = [] } = ctx;
    if (String(args[0] || '').toLowerCase() === 'category') {
      return sendCommandList(socket, from, ctx, decodeURIComponent(String(args[1] || '')));
    }
    const page = String(args[0] || '').toLowerCase() === 'page' ? Number(args[1]) || 1 : 1;
    return sendCategoryList(socket, from, ctx, page);
  }
};
