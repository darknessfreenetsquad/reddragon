
'use strict';

const { generateWAMessageFromContent, proto } = require('@whiskeysockets/baileys');
const { loadPlugins } = require('../plugin-loader');
const { getHeader, getFooter } = require('../lib/theme');
const { getImageUrl, getActiveImageTheme } = require('../lib/image-themes');
const { isInteractiveButtonsEnabled } = require('../lib/button-config');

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
  { name: 'SYSTEM', commands: ['mode', 'auto', 'setting', 'button', 'imagetheme', 'setimage', 'owner', 'sudo'] },
  { name: 'TOOLS', commands: ['weather', 'translate', 'define', 'wiki', 'currency', 'calc', 'calculator', 'time', 'worldtime', 'short', 'pair', 'country'] },
  { name: 'UPLOADER', commands: ['upload', 'tourl', 'geturl', 'uguu', 'paste'] },
  { name: 'UTILITY', commands: ['vv', 'viewonce', 'vo', 'once', 'rvo', 'profile', 'help'] },
  { name: 'WA-BUSINESS', commands: ['business', 'catalog', 'product', 'cart'] }
];

const HIDDEN = new Set(['menu', 'musicaudio', 'musicdoc', 'todoc', 'tomusic', 'tosticker', 'ttstalk', 'igstalk', 'githubstalk', 'imageblur']);
const CATEGORY_PAGE_SIZE = 8;
const COMMAND_PAGE_SIZE = 7;

function greeting() {
  const hour = Number(new Intl.DateTimeFormat('en-ZA', { timeZone: 'Africa/Johannesburg', hour: '2-digit', hour12: false }).format(new Date()));
  if (hour < 12) return 'ɢᴏᴏᴅ ᴍᴏʀɴɪɴɢ';
  if (hour < 17) return 'ɢᴏᴏᴅ ᴀꜰᴛᴇʀɴᴏᴏɴ';
  return 'ɢᴏᴏᴅ ᴇᴠᴇɴɪɴɢ';
}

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

function singleSelectButton(title, sectionTitle, rows) {
  return {
    name: 'single_select',
    buttonParamsJson: JSON.stringify({
      title,
      sections: [{ title: sectionTitle, rows }]
    })
  };
}

function themedCaption(prefix, themeName, heading, prompt, senderNumber) {
  return [
    `👋 ${greeting()}${senderNumber ? ` @${senderNumber}` : ''}`,
    heading,
    `🎨 ɪᴍᴀɢᴇ ᴛʜᴇᴍᴇ: ${themeName}`,
    '',
    ...getHeader(prefix),
    '',
    ...getFooter(prefix),
    '',
    prompt
  ].join('\n');
}

async function sendThemedMenuPicker(socket, jid, ctx, options) {
  const { prefix = '.', title, pickerTitle, sectionTitle, rows, prompt } = options;
  const theme = getActiveImageTheme() || { name: 'Redragon' };
  const imageUrl = getImageUrl('menu', theme.name);
  const footer = '© ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs';
  const caption = themedCaption(prefix, theme.name, title, prompt, ctx.senderNumber);
  const contextInfo = ctx.sender ? { mentionedJid: [ctx.sender] } : undefined;

  // 2 buttons: Pair link + Open menu
  const interactiveButtons = [
    {
      name: 'cta_url',
      buttonParamsJson: JSON.stringify({
        display_text: '🔗 PAIR WHATSAPP',
        url: 'https://panel.reddragonrsa.com/pair',
        merchant_url: 'https://panel.reddragonrsa.com/pair'
      })
    },
    singleSelectButton(pickerTitle, sectionTitle, rows)
  ];

  const fallbackText = [
    caption,
    '',
    'ᴍᴇɴᴜ ᴄᴀᴛᴇɢᴏʀɪᴇs:',
    ...rows.map((row, i) => `${i + 1}. ${row.title}  →  ${row.rowId}`)
  ].join('\n');

  if (imageUrl) {
    try {
      await socket.sendMessage(jid, {
        image: { url: imageUrl },
        caption,
        title: 'ʀᴇᴅ xᴍᴅ ᴍᴇɴᴜ',
        subtitle: `ɪᴍᴀɢᴇ ᴛʜᴇᴍᴇ: ${theme.name}`,
        footer,
        interactiveButtons,
        contextInfo
      }, { quoted: ctx.msg });
      return;
    } catch (error) {
      console.warn('Themed menu picker failed; trying a plain text menu:', error.message);
      try {
        await socket.sendMessage(jid, {
          image: { url: imageUrl },
          caption: fallbackText,
          footer,
          interactiveButtons,
          contextInfo
        }, { quoted: ctx.msg });
        return;
      } catch (imageError) {
        console.warn('Menu image fallback failed:', imageError.message);
      }
    }
  }

  // Text fallback if no image theme is available
  try {
    const interactiveMessage = proto.Message.InteractiveMessage.create({
      body: proto.Message.InteractiveMessage.Body.create({ text: caption }),
      footer: proto.Message.InteractiveMessage.Footer.create({ text: footer }),
      header: proto.Message.InteractiveMessage.Header.create({
        title: 'ʀᴇᴅ xᴍᴅ ᴍᴇɴᴜ',
        subtitle: `ɪᴍᴀɢᴇ ᴛʜᴇᴍᴇ: ${theme.name}`,
        hasMediaAttachment: false
      }),
      nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
        buttons: interactiveButtons,
        messageParamsJson: ''
      })
    });

    const generated = generateWAMessageFromContent(jid, {
      viewOnceMessage: {
        message: {
          messageContextInfo: {
            deviceListMetadata: {},
            deviceListMetadataVersion: 2
          },
          interactiveMessage
        }
      }
    }, {
      userJid: socket.user?.id,
      quoted: ctx.msg
    });

    await socket.relayMessage(jid, generated.message, {
      messageId: generated.key.id
    });
  } catch (error) {
    console.warn('Native menu picker failed; sending command-list fallback:', error.message);
    await socket.sendMessage(jid, {
      text: fallbackText,
      footer,
      interactiveButtons,
      contextInfo
    }, { quoted: ctx.msg });
  }
}

async function sendBasicTextMenu(socket, jid, ctx) {
  const prefix = ctx.prefix || '.';
  const categories = getCategories();
  const commands = categories.reduce((total, category) => total + category.commands.length, 0);
  const lines = [
    `👋 ${greeting()}${ctx.senderNumber ? ' @' + ctx.senderNumber : ''}`,
    '╭━━━〔 RED XMD MENU 〕━━━╮',
    `┃ 👑 Commands: ${commands}`,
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
    text: lines.join('\\n'),
    contextInfo: ctx.sender ? { mentionedJid: [ctx.sender] } : undefined
  }, { quoted: ctx.msg });
}

async function sendCategoryList(socket, jid, ctx, page = 1) {
  const data = categoryPage(page);
  const prefix = ctx.prefix || '.';
  const rows = data.categories.map(category => ({
    title: `${category.name} (${category.commands.length})`,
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

  const theme = getActiveImageTheme()?.name || 'Redragon';
  await sendThemedMenuPicker(socket, jid, ctx, {
    prefix,
    title: 'RED XMD MENU',
    pickerTitle: 'Open menu',
    sectionTitle: '❌ CATEGORIES',
    rows,
    prompt: `Choose a menu category • Page ${data.page}/${data.totalPages} • Image theme: ${theme}`
  });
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
  rows.push({ title: '← BACK TO CATEGORIES', description: 'Return to categories', rowId: prefix + 'menu' });

  const theme = getActiveImageTheme()?.name || 'Redragon';
  await sendThemedMenuPicker(socket, jid, ctx, {
    prefix,
    title: `${category.name.toUpperCase()} COMMANDS`,
    pickerTitle: 'Open commands',
    sectionTitle: `${category.name.toUpperCase()} COMMANDS`,
    rows,
    prompt: `Choose a command • Page ${page}/${totalPages} • ${category.commands.length} commands • Image theme: ${theme}`
  });
}

module.exports = {
  commands: ['menu', 'help', 'list'],
  getCategories,
  async run(ctx) {
    const { socket, from, args = [] } = ctx;
    const userConfig = await ctx.getUserConfig?.() || {};
    if (!isInteractiveButtonsEnabled(userConfig)) {
      return sendBasicTextMenu(socket, from, ctx);
    }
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
