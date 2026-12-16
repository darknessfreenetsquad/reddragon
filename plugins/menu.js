'use strict';

const { loadPlugins } = require('../plugin-loader');
const { getHeader, getFooter } = require('../lib/theme');
const { getImageUrl, getActiveImageTheme } = require('../lib/image-themes');
const { sendListSelection } = require('../lib/interactive-buttons');
const { areInteractiveButtonsEnabled } = require('../lib/button-config');

const CATEGORIES = [
  { icon: '⬇️', name: 'Downloaders', commands: ['download', 'movie', 'movies', 'clip', 'vlipsy', 'ytdl', 'ytvideo', 'ytaudio', 'ytsearch', 'ytv1', 'ytv2'] },
  { icon: '🌐', name: 'Social Media', commands: ['fb', 'facebook', 'instagram', 'ig', 'tiktok', 'tt', 'twitter', 'tw'] },
  { icon: '🎵', name: 'Music & Audio', commands: ['play', 'music', 'audius', 'soundcloud', 'jamendo', 'spotify', 'applemusic', 'lyrics'] },
  { icon: '🎬', name: 'Anime', commands: ['anime2', 'waifu'] },
  { icon: '🔧', name: 'Other Tools', commands: ['ssweb', 'tts', 'qr', 'nsfw', 'upload', 'blur'] },
  { icon: '🖼️', name: 'Cards & Images', commands: ['welcome', 'goodbye', 'rank', 'quote', 'wanted', 'jail', 'ytcard', 'faketweet', 'fakeytcomment', 'resize', 'imgresize', 'fullpp', 'fullppgroup', 'groupfullpp'] },
  { icon: '🧰', name: 'Utilities', commands: ['weather', 'translate', 'define', 'dictionary', 'wiki', 'wikipedia', 'currency', 'exchange', 'npm', 'npmpackage', 'country', 'calc', 'calculator', 'time', 'worldtime', 'short', 'jid', 'sticker', 'vv', 'pair', 'converctor', 'converter', 'tourl', 'to-doc', 'to-music', 'to-sticker', 'tgstickers', 'update'] },
  { icon: '😄', name: 'Fun & Games', commands: ['joke', 'meme', 'roast', 'flirt', 'gif', 'truth', 'dare', 'trivia', 'riddle', 'rps'] },
  { icon: '🕵️', name: 'Stalker', commands: ['stalktiktok', 'stalkinstagram', 'stalkgithub'] },
  { icon: '🕌', name: 'Religion', commands: ['quran', 'bible'] },
  { icon: '👥', name: 'Group', commands: ['add', 'kick', 'kickall', 'promote', 'demote', 'groupstatus', 'mute', 'open', 'adddescription', 'addstgroup', 'addstchannel'] },
  { icon: '📊', name: 'Status & Bot Info', commands: ['alive', 'ping', 'profile', 'stats', 'setting', 'mode', 'wtype', 'imagetheme', 'setimage', 'statusview'] },
  { icon: '👑', name: 'Owner', commands: ['owner', 'broadcast', 'admin', 'newsletter', 'deleteme', 'sudo', 'button'] }
];

const BAR = '┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄';
const HIDDEN_COMMANDS = new Set(['musicaudio', 'musicdoc', 'to-url', 'todoc', 'tomusic', 'tosticker', 'ttstalk', 'igstalk', 'githubstalk', 'imageblur', 'animepics', 'randomanime', 'animequotes', 'exchange', 'npmpackage', 'worldtime', 'wikipedia', 'calculator', 'dareapi', 'truthapi']);
const CATEGORY_PAGE_SIZE = 8;
const COMMAND_PAGE_SIZE = 7;
const MENU_BRAND = 'ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs';
const MENU_TAGLINE = 'ᴍᴀᴋᴇ ᴛʜɪɴɢs ᴄᴏᴏʟ';

function slugify(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function getCommandList() {
  const available = new Set(loadPlugins().keys());
  for (const command of ['menu', 'help', 'menu2', 'menu3']) available.delete(command);
  HIDDEN_COMMANDS.forEach(command => available.delete(command));
  const ordered = [];
  for (const category of CATEGORIES) {
    for (const command of category.commands) {
      if (available.delete(command)) ordered.push(command);
    }
  }
  ordered.push(...[...available].sort());
  return ordered;
}

function getAvailableCategories() {
  const available = new Set(loadPlugins().keys());
  for (const command of ['menu', 'help', 'menu2', 'menu3']) available.delete(command);
  HIDDEN_COMMANDS.forEach(command => available.delete(command));
  const categories = CATEGORIES.map(category => ({
    ...category,
    availableCommands: category.commands.filter(command => available.has(command))
  })).filter(category => category.availableCommands.length);
  const assigned = new Set(categories.flatMap(category => category.availableCommands));
  const remaining = [...available].filter(command => !assigned.has(command)).sort();
  if (remaining.length) {
    categories.push({ icon: '🧩', name: 'Other Commands', commands: remaining, availableCommands: remaining });
  }
  return categories;
}

function buildMenu(prefix) {
  const registry = loadPlugins();
  const available = new Set(registry.keys());
  for (const command of ['menu', 'help', 'menu2', 'menu3']) available.delete(command);
  HIDDEN_COMMANDS.forEach(command => available.delete(command));
  const assigned = new Set();
  const sections = [];

  for (const category of CATEGORIES) {
    const commands = category.commands.filter(command => available.has(command));
    if (!commands.length) continue;
    commands.forEach(command => assigned.add(command));
    sections.push([
      `╭─「 ${category.icon} ${category.name} 」`,
      ...commands.map(command => `┃  ⌬ ─· \`${prefix}${command}\``),
      `╰${BAR}╯`
    ].join('\n'));
  }

  const remaining = [...available].filter(command => !assigned.has(command)).sort();
  if (remaining.length) {
    sections.push([
      '╭─「 🧩 Other Commands 」',
      ...remaining.map(command => `┃  ⌬ ─· \`${prefix}${command}\``),
      `╰${BAR}╯`
    ].join('\n'));
  }
  return [...getHeader(prefix), '', ...sections.join('\n\n').split('\n'), '', ...getFooter(prefix)].join('\n');
}

function buildCategoryRows(prefix, page = 1) {
  const categories = getAvailableCategories();
  const totalPages = Math.max(1, Math.ceil(categories.length / CATEGORY_PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, Number(page) || 1), totalPages);
  const start = (currentPage - 1) * CATEGORY_PAGE_SIZE;
  const rows = categories.slice(start, start + CATEGORY_PAGE_SIZE).map(category => ({
    title: `${category.icon} ${category.name}`.slice(0, 24),
    description: `There are ${category.availableCommands.length} commands`,
    id: `${prefix}menu category ${slugify(category.name)} page 1`
  }));
  if (currentPage > 1) rows.push({ title: '← Previous categories', description: 'Go to the previous page', id: `${prefix}menu categories page ${currentPage - 1}` });
  if (currentPage < totalPages) rows.push({ title: 'Next categories →', description: 'Browse more categories', id: `${prefix}menu categories page ${currentPage + 1}` });
  return { rows, page: currentPage, totalPages, total: categories.length };
}

function buildCommandRows(prefix, categorySlug, page = 1) {
  const category = getAvailableCategories().find(item => slugify(item.name) === categorySlug);
  if (!category) return null;
  const commands = category.availableCommands;
  const totalPages = Math.max(1, Math.ceil(commands.length / COMMAND_PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, Number(page) || 1), totalPages);
  const start = (currentPage - 1) * COMMAND_PAGE_SIZE;
  const rows = commands.slice(start, start + COMMAND_PAGE_SIZE).map(command => ({
    title: `${prefix}${command}`.slice(0, 24),
    description: `Run ${prefix}${command}`,
    id: `${prefix}${command}`
  }));
  if (currentPage > 1) rows.push({ title: '← Previous commands', description: 'Go to the previous page', id: `${prefix}menu category ${categorySlug} page ${currentPage - 1}` });
  if (currentPage < totalPages) rows.push({ title: 'Next commands →', description: 'Browse more commands', id: `${prefix}menu category ${categorySlug} page ${currentPage + 1}` });
  rows.push({ title: '← Back to categories', description: 'Choose another category', id: `${prefix}menu` });
  return { category, rows, page: currentPage, totalPages, total: commands.length };
}

async function sendText(socket, from, text, msg) {
  await socket.sendMessage(from, { text }, { quoted: msg });
}

module.exports = {
  commands: ['menu', 'help', 'menu2', 'menu3'],
  buildMenu,
  getCommandList,
  getAvailableCategories,
  buildCategoryRows,
  buildCommandRows,
  async run(ctx) {
    const { socket, msg, from, prefix = '.', args = [], command = 'menu', getUserConfig } = ctx;
    const buttonsEnabled = await areInteractiveButtonsEnabled({ getUserConfig });
    if (command === 'menu2') {
      await sendText(socket, from, buildMenu(prefix), msg);
      return;
    }
    if (!buttonsEnabled) {
      await sendText(socket, from, buildMenu(prefix), msg);
      return;
    }

    const theme = getActiveImageTheme()?.name || 'Redragon';
    const imageUrl = getImageUrl('menu');
    const isCategoryRequest = String(args[0] || '').toLowerCase() === 'category';
    const isCategoryPage = String(args[0] || '').toLowerCase() === 'categories' && String(args[1] || '').toLowerCase() === 'page';

    if (isCategoryRequest) {
      const categorySlug = String(args[1] || '');
      const page = String(args[2] || '').toLowerCase() === 'page' ? args[3] : args[2];
      const selection = buildCommandRows(prefix, categorySlug, page);
      if (!selection) {
        await sendText(socket, from, `Category not found. Use ${prefix}menu to browse categories.`, msg);
        return;
      }
      await sendListSelection(socket, from, {
        title: `RED XMD · ${selection.category.name}`,
        listTitle: `Commands · ${selection.page}/${selection.totalPages}`,
        text: `Select a command from ${selection.category.name}. ${selection.total} commands available.`,
        footer: '© ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs',
        sections: [{ title: selection.category.name, rows: selection.rows }],
        quoted: msg
      });
      return;
    }

    const categoryPage = isCategoryPage ? args[2] : 1;
    const selection = buildCategoryRows(prefix, categoryPage);
    const intro = [
      MENU_BRAND,
      MENU_TAGLINE,
      `🎨 IMAGE THEME: ${theme}`,
      `✦ TOTAL PLUGINS: ${new Set(loadPlugins().values()).size}`,
      `✦ TOTAL COMMANDS: ${getCommandList().length}`,
      '',
      'Tap Browse Categories and choose a category to see its commands.',
      `Use ${prefix}menu2 for the full text list.`
    ].join('\n');

    if (!isCategoryPage) {
      try {
        if (imageUrl) {
          await socket.sendMessage(from, { image: { url: imageUrl }, caption: intro }, { quoted: msg });
        } else {
          await sendText(socket, from, intro, msg);
        }
      } catch (error) {
        console.warn('[MENU] Menu artwork failed; sending text intro:', error.message);
        await sendText(socket, from, intro, msg);
      }
    }

    await sendListSelection(socket, from, {
      title: 'RED XMD MENU',
      listTitle: 'Browse Categories',
      text: isCategoryPage ? `Choose a category · Page ${selection.page}/${selection.totalPages}` : 'Tap the button below to browse command categories.',
      footer: '© ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs',
      sections: [{ title: `Categories · ${selection.total}`, rows: selection.rows }],
      quoted: msg
    });
  }
};
