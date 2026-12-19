'use strict';

const { loadPlugins } = require('../plugin-loader');
const { getActiveImageTheme } = require('../lib/image-themes');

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
// WhatsApp list messages allow at most 10 rows total, including navigation rows.
const CATEGORY_PAGE_SIZE = 8;
const COMMAND_PAGE_SIZE = 7;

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

function pageNumber(value) {
  const page = Number(value);
  return Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
}

function categoryPage(page = 1) {
  const all = getCategories();
  const totalPages = Math.max(1, Math.ceil(all.length / CATEGORY_PAGE_SIZE));
  const current = Math.min(pageNumber(page), totalPages);
  return { categories: all.slice((current - 1) * CATEGORY_PAGE_SIZE, current * CATEGORY_PAGE_SIZE), page: current, totalPages };
}

function addQuickActions(socket, jid, ctx) {
  return socket.sendMessage(jid, { text: 'Quick actions: Pair WhatsApp or return to Menu.' }, { quoted: ctx.msg });
}

async function sendCategoryList(socket, jid, ctx, page = 1) {
  const data = categoryPage(page);
  const prefix = ctx.prefix || '.';
  const rows = data.categories.map(category => ({
    title: category.name,
    description: 'There are ' + category.commands.length + ' commands',
    rowId: prefix + 'menu category ' + encodeURIComponent(category.name)
  }));
  if (data.page > 1) rows.push({
    title: '← PREVIOUS CATEGORIES',
    description: 'Go to page ' + (data.page - 1),
    rowId: prefix + 'menu page ' + (data.page - 1)
  });
  if (data.page < data.totalPages) rows.push({
    title: 'NEXT CATEGORIES →',
    description: 'Go to page ' + (data.page + 1),
    rowId: prefix + 'menu page ' + (data.page + 1)
  });
  const theme = getActiveImageTheme()?.name || 'RedDragon';
  const text = ['RED XMD', 'IMAGE THEME: ' + theme, 'Choose a command category below.'].join('\n');
  await socket.sendMessage(jid, {
    text,
    footer: '© ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs',
    title: 'RED XMD MENU',
    buttonText: 'Select',
    sections: [{ title: 'COMMAND CATEGORIES', rows }]
  }, { quoted: ctx.msg });
  await addQuickActions(socket, jid, ctx);
}

async function sendCommandList(socket, jid, ctx, categoryName, requestedPage = 1) {
  const category = getCategories().find(item => item.name.toLowerCase() === categoryName.toLowerCase());
  if (!category) return sendCategoryList(socket, jid, ctx, 1);

  const prefix = ctx.prefix || '.';
  const totalPages = Math.max(1, Math.ceil(category.commands.length / COMMAND_PAGE_SIZE));
  const page = Math.min(pageNumber(requestedPage), totalPages);
  const start = (page - 1) * COMMAND_PAGE_SIZE;
  const commands = category.commands.slice(start, start + COMMAND_PAGE_SIZE);
  const encodedCategory = encodeURIComponent(category.name);
  const rows = commands.map(command => ({
    title: prefix + command,
    description: 'Run command',
    rowId: prefix + command
  }));
  if (page > 1) rows.push({
    title: '← PREVIOUS COMMANDS',
    description: 'Go to page ' + (page - 1),
    rowId: prefix + 'menu category ' + encodedCategory + ' ' + (page - 1)
  });
  if (page < totalPages) rows.push({
    title: 'NEXT COMMANDS →',
    description: 'Go to page ' + (page + 1),
    rowId: prefix + 'menu category ' + encodedCategory + ' ' + (page + 1)
  });
  rows.push({ title: '← BACK TO CATEGORIES', description: 'Return to menu', rowId: prefix + 'menu' });

  await socket.sendMessage(jid, {
    text: 'Category: ' + category.name + '\nSelect a command to run.',
    footer: category.commands.length + ' commands • Page ' + page + '/' + totalPages,
    title: category.name,
    buttonText: 'Select',
    sections: [{ title: category.name, rows }]
  }, { quoted: ctx.msg });
  await addQuickActions(socket, jid, ctx);
}

module.exports = {
  commands: ['menu', 'help'],
  getCategories,
  async run(ctx) {
    const { socket, from, args = [] } = ctx;
    if (String(args[0] || '').toLowerCase() === 'category') {
      let categoryName = String(args[1] || '');
      try {
        categoryName = decodeURIComponent(categoryName);
      } catch (_) {
        // Treat an invalid escape sequence literally; normal category names remain usable.
      }
      return sendCommandList(socket, from, ctx, categoryName, args[2]);
    }
    const page = String(args[0] || '').toLowerCase() === 'page' ? args[1] : 1;
    return sendCategoryList(socket, from, ctx, page);
  }
};
