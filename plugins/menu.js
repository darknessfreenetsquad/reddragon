'use strict';

const { loadPlugins } = require('../plugin-loader');
const { getHeader, getFooter } = require('../lib/theme');
const { getImageUrl, getActiveImageTheme } = require('../lib/image-themes');

const CATEGORIES = [
  { icon: '⬇️', name: 'Downloaders', commands: ['download', 'movie', 'movies', 'fb', 'facebook', 'instagram', 'ig', 'tiktok', 'tt', 'twitter', 'tw', 'clip', 'vlipsy', 'ytdl', 'ytvideo', 'ytaudio', 'ytsearch', 'ytv1', 'ytv2'] },
  { icon: '🎵', name: 'Music & Audio', commands: ['play', 'music', 'audius', 'soundcloud', 'jamendo', 'spotify', 'applemusic', 'lyrics', 'songsearch', 'findsong', 'trending', 'audiomacktrending', 'ceenaija'] },
  { icon: '🎬', name: 'Anime', commands: ['anime', 'anime2', 'waifu', 'crunchyroll'] },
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
  async run(ctx) {
    const { socket, msg, from, prefix, getUserConfig } = ctx;
    const menuText = buildMenu(prefix);
    const theme = getActiveImageTheme()?.name || 'Redragon';
    const buttons = [
      { buttonId: `${prefix}alive`, buttonText: { displayText: 'ALIVE' }, type: 1 },
      { buttonId: `${prefix}ping`, buttonText: { displayText: 'PING' }, type: 1 },
      { buttonId: `${prefix}play`, buttonText: { displayText: 'PLAY MUSIC' }, type: 1 },
      { buttonId: `${prefix}imagetheme`, buttonText: { displayText: 'IMAGE THEMES' }, type: 1 },
      { buttonId: `${prefix}rps rock`, buttonText: { displayText: 'RPS' }, type: 1 }
    ];

    await socket.sendMessage(from, { react: { text: '🔴', key: msg.key } }).catch(() => {});
    const userConfig = await getUserConfig?.() || {};
    const buttonsEnabled = userConfig.MENU_BUTTONS_ENABLED !== false;

    try {
      await sendWithTimeout(socket, from, {
        image: { url: getImageUrl('menu') },
        caption: `${menuText}\\n🎨 Image Theme: ${theme}`
      }, { quoted: msg });
    } catch (error) {
      console.warn('Menu image failed; continuing with text menu:', error.message);
      await sendWithTimeout(socket, from, {
        text: `${menuText}\\n🎨 Image Theme: ${theme}`
      }, { quoted: msg });
    }

    if (!buttonsEnabled) return;

    const nativeButtons = buttons.map(button => ({
      name: 'quick_reply',
      buttonParamsJson: JSON.stringify({
        display_text: button.buttonText.displayText,
        id: button.buttonId
      })
    }));

    try {
      await sendWithTimeout(socket, from, {
        text: 'Choose a RedDragon action:',
        title: 'RED XMD QUICK MENU',
        footer: `RedDragon • ${theme}`,
        interactiveButtons: nativeButtons
      }, { quoted: msg });
    } catch (nativeError) {
      console.warn('Native-flow buttons unavailable; trying legacy buttons:', nativeError.message);
      try {
        await sendWithTimeout(socket, from, {
          text: 'Choose a RedDragon action:',
          footer: `RedDragon • ${theme}`,
          buttons
        }, { quoted: msg });
      } catch (legacyError) {
        console.error('Menu buttons unavailable; text commands remain active:', legacyError.message);
        await sendWithTimeout(socket, from, {
          text: 'Quick buttons are not supported by the current WhatsApp connection. Use the commands shown in the menu.'
        }, { quoted: msg }).catch(() => {});
      }
    }
  }
};
