'use strict';

const path = require('path');
const config = require('../config');
const { getActiveImageTheme, setActiveImageTheme } = require('./image-themes');

const PLUGINS_DIR = path.join(__dirname, '..', 'plugins');
const BAR = '┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄';
const FIXED_STRINGS = {
  global: {
    headerName: '𝙍𝙀𝘿 𝙓𝙈𝘿',
    botName: '🔴 RED DRAGON DFS',
    footer: '© ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs'
  }
};

// Text themes were retired. Artwork is now the only selectable theme system.
function listThemes() {
  return [];
}

function loadTheme() {
  return null;
}

function getActiveTheme() {
  return FIXED_STRINGS;
}

function getActiveThemeName() {
  return getActiveImageTheme()?.name || config.IMAGE_THEME || 'Redragon';
}

function setActiveTheme(name) {
  return setActiveImageTheme(name);
}

function getStr(key) {
  return FIXED_STRINGS.global[key] || null;
}

function getPluginCount() {
  // Count distinct plugin modules that actually load, not every .js file.
  const { loadPlugins } = require('../plugin-loader');
  return new Set(loadPlugins(PLUGINS_DIR).values()).size;
}

function smallCaps(value) {\n  const map = { a:'ᴀ',b:'ʙ',c:'ᴄ',d:'ᴅ',e:'ᴇ',f:'ꜰ',g:'ɢ',h:'ʜ',i:'ɪ',j:'ᴊ',k:'ᴋ',l:'ʟ',m:'ᴍ',n:'ɴ',o:'ᴏ',p:'ᴘ',q:'ǫ',r:'ʀ',s:'s',t:'ᴛ',u:'ᴜ',v:'ᴠ',w:'ᴡ',x:'x',y:'ʏ',z:'ᴢ' };\n  return String(value || '').toLowerCase().replace(/[a-z]/g, letter => map[letter] || letter);\n}\n\nfunction greeting() {\n  const hour = Number(new Intl.DateTimeFormat('en-ZA', { timeZone: 'Africa/Johannesburg', hour: '2-digit', hour12: false }).format(new Date()));\n  if (hour < 12) return 'ɢᴏᴏᴅ ᴍᴏʀɴɪɴɢ';\n  if (hour < 17) return 'ɢᴏᴏᴅ ᴀꜰᴛᴇʀɴᴏᴏɴ';\n  return 'ɢᴏᴏᴅ ᴇᴠᴇɴɪɴɢ';\n}\n\nfunction getSouthAfricanTime() {
  return new Intl.DateTimeFormat('en-ZA', {
    timeZone: 'Africa/Johannesburg', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false
  }).format(new Date());
}

function getHeader(prefix = config.PREFIX || '.') {
  const name = getStr('headerName');
  return [
    `╭─ׁ━❍─↻${name}↺─❍━╮`,\n    `┃  👋 ${greeting()}`,
    `┃  ⌬ ${getSouthAfricanTime()}`,
    `┃  ⌬ ${getPluginCount()} plugins loaded`,
    `┃  ⌬ Prefix: \`${prefix}\``,
    `┃  ⌬ ɪᴍᴀɢᴇ ᴛʜᴇᴍᴇ: ${smallCaps(getActiveThemeName())}`,
    `╰${BAR}╯`
  ];
}

function getFooter(prefix = config.PREFIX || '.') {
  return [
    `╭${BAR}╮`,
    `┃  💡 \`${prefix}help <cmd>\``,
    `┃  ${getStr('footer')}`,
    `╰${BAR}╯`,
    `╰─ׁ━❍─↻${getStr('headerName')}↺─❍━╯`
  ];
}

function fmt(body, prefix = config.PREFIX || '.') {
  const lines = String(body || '').trim().split('\n');
  const content = lines.map(line => line ? `┃  ⌬ ${line}` : '┃');
  return [...getHeader(prefix), ...content, ...getFooter(prefix)].join('\n');
}

function redDragon(title, lines = [], fallbackFooter = '') {
  const body = [`*${title}*`, ...lines.filter(Boolean)];
  const formatted = fmt(body.join('\n'));
  return formatted || fallbackFooter;
}

function isThemedText(value) {
  return typeof value === 'string' && value.includes(getStr('headerName'));
}

module.exports = {
  listThemes,
  loadTheme,
  getActiveTheme,
  getActiveThemeName,
  setActiveTheme,
  getStr,
  getPluginCount,
  getSouthAfricanTime,
  getHeader,
  getFooter,
  fmt,
  redDragon,
  isThemedText
};
