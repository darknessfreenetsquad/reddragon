'use strict';

const { loadPlugins } = require('../plugin-loader');
const { getHeader, getFooter } = require('../lib/theme');
const { getImageUrl, getActiveImageTheme } = require('../lib/image-themes');
const { sendQuickReplyButtons } = require('../lib/interactive-buttons');
const { areInteractiveButtonsEnabled } = require('../lib/button-config');

const CATEGORIES = [
  { icon: '⬇️', name: 'Downloaders', commands: ['download', 'movie', 'movies', 'clip', 'vlipsy', 'ytdl', 'ytvideo', 'ytaudio', 'ytsearch', 'ytv1', 'ytv2'] },
  { icon: '🌐', name: 'Social Media', commands: ['fb', 'facebook', 'instagram', 'ig', 'tiktok', 'tt', 'twitter', 'tw'] },
  { icon: '🎵', name: 'Music & Audio', commands: ['play', 'music', 'audius', 'soundcloud', 'jamendo', 'spotify', 'applemusic', 'lyrics'] },
  { icon: '🎬', name: 'Anime', commands: ['anime2', 'waifu'] },
  { icon: '🔧', name: 'Other Tools', commands: ['ssweb', 'tts', 'qr', 'nsfw', 'upload', 'blur'] },
  { icon: '🖼️', name: 'Cards & Images', commands: ['welcome', 'goodbye', 'rank', 'quote', 'wanted', 'jail', 'ytcard', 'faketweet', 'fakeytcomment', 'resize', 'imgresize', 'fullpp', 'fullppgroup', 'groupfullpp'] },
  { icon: '🔧', name: 'Utilities', commands: ['weather', 'translate', 'define', 'dictionary', 'wiki', 'wikipedia', 'currency', 'exchange', 'npm', 'npmpackage', 'country', 'calc', 'calculator', 'time', 'worldtime', 'short', 'jid', 'sticker', 'vv', 'pair', 'converctor', 'converter', 'tourl', 'to-doc', 'to-music', 'to-sticker', 'tgstickers', 'update'] },
  { icon: '😄', name: 'Fun & Games', commands: ['joke', 'meme', 'roast', 'flirt', 'gif', 'truth', 'dare', 'trivia', 'riddle', 'rps'] },
  { icon: '🕵️', name: 'Stalk', commands: ['stalktiktok', 'stalkinstagram', 'stalkgithub'] },
  { icon: '🕌', name: 'Religion', commands: ['quran', 'bible'] },
  { icon: '👥', name: 'Group', commands: ['add', 'kick', 'kickall', 'promote', 'demote', 'groupstatus', 'mute', 'open', 'adddescription', 'addstgroup', 'addstchannel'] },
  { icon: '📊', name: 'Bot Info', commands: ['alive', 'ping', 'profile', 'stats', 'setting', 'mode', 'wtype', 'imagetheme', 'setimage', 'statusview'] },
  { icon: '👑', name: 'Owner', commands: ['owner', 'broadcast', 'admin', 'newsletter', 'deleteme', 'sudo', 'button'] }
];
const BAR = '┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄';
const HIDDEN_COMMANDS = new Set(['musicaudio', 'musicdoc', 'to-url', 'todoc', 'tomusic', 'tosticker', 'ttstalk', 'igstalk', 'githubstalk', 'imageblur', 'animepics', 'randomanime', 'animequotes', 'exchange', 'npmpackage', 'worldtime', 'wikipedia', 'calculator', 'dareapi', 'truthapi']);
const COMMANDS_PER_PAGE = 3;
const MENU_BRAND = 'ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs';
const MENU_TAGLINE = 'ᴍᴀᴋᴇ ᴛʜɪɴɢs ᴄᴏᴏʟ';

async function sendWithTimeout(socket, jid, message, options, timeoutMs = 5000) {
  let timer;
  try {
    return await Promise.race([
      socket.sendMessage(jid, message, options),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Message send timed out')), timeoutMs); })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function getCommandList() {
  const available = new Set(loadPlugins().keys());
  available.delete('menu');
  available.delete('help');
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

function parsePage(args = []) {
  if (String(args[0] || '').toLowerCase() !== 'page') return 1;
  const requested = Number.parseInt(args[1], 10);
  return Number.isFinite(requested) ? Math.max(1, requested) : 1;
}

function buildCommandPage(prefix, page = 1) {
  const commands = getCommandList();
  const totalPages = Math.max(1, Math.ceil(commands.length / COMMANDS_PER_PAGE));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const start = (currentPage - 1) * COMMANDS_PER_PAGE;
  const visible = commands.slice(start, start + COMMANDS_PER_PAGE);
  const buttons = visible.map(command => ({ label: `${prefix}${command}`, id: `${prefix}${command}` }));
  if (start + visible.length < commands.length) {
    buttons.push({ label: 'NEXT →', id: `${prefix}menu page ${currentPage + 1}` });
  }
  return {
    commands,
    page: currentPage,
    totalPages,
    start,
    end: start + visible.length,
    buttons
  };
}

function buildMenu(prefix) {
  const registry = loadPlugins();
  const available = new Set(registry.keys());
  available.delete('menu');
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

  const remaining = [...available].filter(command => !assigned.has(command));
  if (remaining.length) {
    sections.push([
      '╭─「 🔧 Other 」',
      ...remaining.map(command => `┃  ⌬ ─· \`${prefix}${command}\``),
      `╰${BAR}╯`
    ].join('\n'));
  }
  return [...getHeader(prefix), '', ...sections.join('\n\n').split('\n'), '', ...getFooter(prefix)].join('\n');
}

module.exports = {
  commands: ['menu', 'help'],
  buildMenu,
  getCommandList,
  buildCommandPage,
  async run(ctx) {
    const { socket, msg, from, prefix = '.', args = [], getUserConfig } = ctx;
    const menuText = buildMenu(prefix);
    const theme = getActiveImageTheme()?.name || 'Redragon';
    const menuImageUrl = getImageUrl('menu');
    const menuCaption = [MENU_BRAND, MENU_TAGLINE, `🎨 IMAGE THEME: ${theme}`, '', menuText].join('\n');
    const buttonsEnabled = await areInteractiveButtonsEnabled({ getUserConfig });
    const isPageRequest = String(args[0] || '').toLowerCase() === 'page';

    if (!isPageRequest) {
      await socket.sendMessage(from, { react: { text: '🔴', key: msg?.key } }).catch(() => {});
    }

    if (!buttonsEnabled) {
      try {
        if (!menuImageUrl) throw new Error('No menu image is configured for the active theme.');
        await sendWithTimeout(socket, from, {
          image: { url: menuImageUrl },
          caption: menuCaption
        }, { quoted: msg });
      } catch (error) {
        console.warn('Menu image failed; continuing with text menu:', error.message);
        await sendWithTimeout(socket, from, {
          text: menuCaption
        }, { quoted: msg });
      }
      return;
    }

    const page = buildCommandPage(prefix, parsePage(args));
    const pageText = [
      menuCaption,
      '',
      `BUTTON PAGE ${page.page}/${page.totalPages} · COMMANDS ${page.start + 1}-${page.end} OF ${page.commands.length}`,
      ...page.commands.slice(page.start, page.end).map(command => `• ${prefix}${command}`),
      '',
      'Tap a command below. Use NEXT for more; commands that need input will show their usage.'
    ].join('\n');
    await sendQuickReplyButtons(socket, from, {
      text: pageText,
      title: 'RED XMD MENU',
      footer: '© ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs',
      image: menuImageUrl ? { url: menuImageUrl } : undefined,
      buttons: page.buttons,
      quoted: msg
    });
  }
};
