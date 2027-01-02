'use strict';

const { loadPlugins } = require('../plugin-loader');
const { getHeader, getFooter } = require('../lib/theme');
const { getImageUrl, getActiveImageTheme } = require('../lib/image-themes');

const CATEGORIES = [
  { name: 'AI', label: 'Artificial Intelligence', commands: ['ai', 'ask', 'chatgpt', 'gemini', 'gpt', 'imagine'] },
  { name: 'AUDIO-EDIT', label: 'Music & Audio', commands: ['bass', 'deep', 'nightcore', 'reverse', 'slow', 'smooth', 'vaporwave'] },
  { name: 'CHANNEL', label: 'Channels', commands: ['channelid', 'newsletter', 'followchannel', 'unfollowchannel', 'react'] },
  { name: 'CODING', label: 'Website & Network', commands: ['github', 'npm', 'paste', 'repo', 'termux'] },
  { name: 'COMMUNITY', label: 'Community', commands: ['groupinfo', 'tagall', 'tagme', 'poll', 'welcome'] },
  { name: 'CONVERTER', label: 'QR & Converter Studio', commands: ['sticker', 'toimage', 'toaudio', 'tovideo', 'tourl', 'to-doc', 'to-music', 'to-sticker', 'converter', 'converctor'] },
  { name: 'DEV', label: 'Bot Info', commands: ['alive', 'ping', 'stats', 'update', 'jid'] },
  { name: 'DOWNLOADER', label: 'Downloaders', commands: ['download', 'movie', 'movies', 'video', 'apk', 'apkinfo', 'apkdownload', 'clip', 'ytdl', 'ytvideo', 'ytaudio', 'ytsearch', 'ytv1', 'ytv2', 'fb', 'facebook', 'instagram', 'ig', 'tiktok', 'tt', 'twitter', 'tw'] },
  { name: 'DECRYPTION', label: 'Security & Decryption', commands: ['hat', 'dark'] },
  { name: 'EDUCATION', label: 'Study & Education', commands: ['bible', 'quran'] },
  { name: 'FUN', label: 'Fun & Games', commands: ['joke', 'meme', 'roast', 'flirt', 'truth', 'dare', 'trivia', 'riddle', 'rps'] },
  { name: 'GROUP', label: 'Group Management', commands: ['add', 'kick', 'kickall', 'promote', 'demote', 'groupstatus', 'mute', 'open', 'adddescription', 'addstgroup', 'addstchannel'] },
  { name: 'IMAGE', label: 'Cards & Images', commands: ['img', 'fullpp', 'fullppgroup', 'groupfullpp', 'resize', 'imgresize', 'waifu'] },
  { name: 'STALKER', label: 'Social Media', commands: ['stalktiktok', 'stalkinstagram', 'stalkgithub'] },
  { name: 'STATUS', label: 'Status Tools', commands: ['status', 'statusview'] },
  { name: 'STICKER', label: 'Stickers', commands: ['sticker', 's', 'take', 'steal'] },
  { name: 'SYSTEM', label: 'Owner & Settings', commands: ['mode', 'auto', 'autojoin', 'setting', 'button', 'imagetheme', 'setimage', 'image-theme', 'owner', 'sudo'] },
  { name: 'TOOLS', label: 'Utilities', commands: ['weather', 'translate', 'define', 'wiki', 'currency', 'calc', 'calculator', 'time', 'worldtime', 'short', 'pair', 'country'] },
  { name: 'UPLOADER', label: 'Uploaders', commands: ['upload', 'tourl', 'to-url', 'paste'] },
  { name: 'UTILITY', label: 'Other Tools', commands: ['vv', 'vv2', 'viewonce', 'vo', 'once', 'rvo', 'profile', 'help'] },
  { name: 'WA-BUSINESS', label: 'WhatsApp Business', commands: ['business', 'catalog', 'product', 'cart'] }
];

const HIDDEN = new Set(['menu', 'musicaudio', 'musicdoc', 'to-url', 'todoc', 'tomusic', 'tosticker', 'ttstalk', 'igstalk', 'githubstalk', 'imageblur']);
function smallCaps(value) {
  const map = { a:'ᴀ',b:'ʙ',c:'ᴄ',d:'ᴅ',e:'ᴇ',f:'ꜰ',g:'ɢ',h:'ʜ',i:'ɪ',j:'ᴊ',k:'ᴋ',l:'ʟ',m:'ᴍ',n:'ɴ',o:'ᴏ',p:'ᴘ',q:'ǫ',r:'ʀ',s:'s',t:'ᴛ',u:'ᴜ',v:'ᴠ',w:'ᴡ',x:'x',y:'ʏ',z:'ᴢ' };
  return String(value || '').toLowerCase().replace(/[a-z]/g, letter => map[letter] || letter);
}

const MENU_BRAND = 'ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs';
const MENU_TAGLINE = 'ᴍᴀᴋᴇ ᴛʜɪɴɢs ᴄᴏᴏʟ';
const PAIR_URL = 'https://panel.reddragonrsa.com/pair';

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
    label: category.label,
    commands: category.commands.filter(command => available.has(command) && !seen.has(command) && seen.add(command))
  })).filter(category => category.commands.length);
  const rest = [...available].filter(command => !seen.has(command)).sort();
  if (rest.length) categories.push({ name: 'OTHER', label: 'Other Commands', commands: rest });
  return categories;
}

function buildTextMenu(prefix = '.', themeName = 'Redragon') {
  const sections = getCategories().map(category => [
    `╭─「 ✦ ${smallCaps(category.label)} ✦ 」`,
    ...category.commands.map(command => `┃  ◈ ${prefix}${command}`),
    '╰' + '┄'.repeat(20)
  ].join('\n'));

  const header = [
    MENU_BRAND,
    MENU_TAGLINE,
    `🎨 ɪᴍᴀɢᴇ ᴛʜᴇᴍᴇ: ${smallCaps(themeName)}`,
    '',
    ...getHeader(prefix),
    ''
  ].join('\n');

  const infoHint = loadPlugins().has('info') ? `┃  💡 ${prefix}info <command>` : `┃  💡 ${prefix}menu / ${prefix}help`;
  const footer = [
    '╭─「 ✦ ᴄᴏᴍᴍᴀɴᴅ ɢᴜɪᴅᴇ ✦ 」',
    infoHint,
    `┃  🌐 Pair WhatsApp: ${PAIR_URL}`,
    `┃  ${MENU_BRAND}`,
    '╰' + '┄'.repeat(20),
    ...getFooter(prefix)
  ].join('\n');

  return [header, sections.join('\n\n'), footer].filter(Boolean).join('\n');
}

async function sendTextMenu(socket, jid, ctx) {
  const prefix = ctx.prefix || '.';
  const theme = getActiveImageTheme() || { name: 'Redragon' };
  const caption = buildTextMenu(prefix, theme.name);
  const imageUrl = getImageUrl('menu', theme.name);

  // WhatsApp image captions are short, so keep the artwork caption compact
  // and send the complete command catalogue as one plain-text message.
  if (imageUrl) {
    try {
      await socket.sendMessage(jid, {
        image: { url: imageUrl },
        caption: `${MENU_BRAND}\n🎨 ɪᴍᴀɢᴇ ᴛʜᴇᴍᴇ: ${smallCaps(theme.name)}`,
        title: 'RED XMD MENU',
        subtitle: `ɪᴍᴀɢᴇ ᴛʜᴇᴍᴇ: ${smallCaps(theme.name)}`,
        footer: '© ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs'
      }, { quoted: ctx.msg });
    } catch (error) {
      console.warn('Themed menu image failed; sending the menu as text:', error.message);
    }
  }

  await socket.sendMessage(jid, { text: caption }, { quoted: ctx.msg });
}

module.exports = {
  commands: ['menu', 'help', 'list'],
  getCategories,
  buildTextMenu,
  async run(ctx) {
    return sendTextMenu(ctx.socket, ctx.from, ctx);
  }
};
