'use strict';

const {
  listImageThemes,
  getActiveImageTheme,
  setActiveImageTheme
} = require('../lib/image-themes');
const { redDragon } = require('../lib/theme');
const { sendQuickReplyButtons } = require('../lib/interactive-buttons');
const { areInteractiveButtonsEnabled } = require('../lib/button-config');

const THEMES_PER_PAGE = 3;

function themePage(page = 1) {
  const themes = listImageThemes();
  const totalPages = Math.max(1, Math.ceil(themes.length / THEMES_PER_PAGE));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const start = (currentPage - 1) * THEMES_PER_PAGE;
  return {
    themes,
    page: currentPage,
    totalPages,
    start,
    visible: themes.slice(start, start + THEMES_PER_PAGE)
  };
}

async function sendThemeChoices(ctx, pageNumber, messageText) {
  const { socket, from, msg, footer, prefix = '.' } = ctx;
  const page = themePage(pageNumber);
  const buttons = page.visible.map(name => ({
    label: name,
    id: `${prefix}imagetheme ${name}`
  }));
  if (page.start + page.visible.length < page.themes.length) {
    buttons.push({ label: 'NEXT →', id: `${prefix}imagetheme page ${page.page + 1}` });
  }

  await sendQuickReplyButtons(socket, from, {
    text: `${messageText}\nTHEMES ${page.start + 1}-${page.start + page.visible.length} OF ${page.themes.length} · PAGE ${page.page}/${page.totalPages}`,
    title: 'IMAGE THEMES',
    footer,
    buttons,
    quoted: msg
  });
}

function textThemeList(active, prefix, footer, lead = '') {
  return redDragon('IMAGE THEMES', [
    lead,
    `Active: ${active.name}`,
    `Available: ${listImageThemes().join(', ')}`,
    `Usage: ${prefix}imagetheme <name>`
  ].filter(Boolean), footer);
}

module.exports = {
  commands: ['imagetheme', 'setimage'],
  themePage,
  async run(ctx) {
    const { socket, msg, from, args = [], isOwner, footer, prefix = '.' } = ctx;
    if (!isOwner) {
      await socket.sendMessage(from, { text: redDragon('IMAGE THEME', ['Owner only.'], footer) }, { quoted: msg });
      return;
    }

    const enabled = await areInteractiveButtonsEnabled(ctx);
    const firstArg = String(args[0] || '').trim();
    if (!firstArg || firstArg.toLowerCase() === 'page') {
      const page = firstArg.toLowerCase() === 'page' ? Number.parseInt(args[1], 10) || 1 : 1;
      const active = getActiveImageTheme();
      if (enabled) {
        await sendThemeChoices(ctx, page, `Active: ${active.name}. Tap a theme to select it.`);
      } else {
        await socket.sendMessage(from, { text: textThemeList(active, prefix, footer) }, { quoted: msg });
      }
      return;
    }

    if (!setActiveImageTheme(firstArg)) {
      const active = getActiveImageTheme();
      if (enabled) {
        await sendThemeChoices(ctx, 1, `Unknown theme: ${firstArg}. Active theme: ${active.name}. Choose an available theme.`);
      } else {
        await socket.sendMessage(from, { text: textThemeList(active, prefix, footer, `Unknown theme: ${firstArg}.`) }, { quoted: msg });
      }
      return;
    }

    const active = getActiveImageTheme();
    if (enabled) {
      const selectedIndex = listImageThemes().findIndex(name => name.toLowerCase() === active.name.toLowerCase());
      const page = Math.floor(Math.max(0, selectedIndex) / THEMES_PER_PAGE) + 1;
      await sendThemeChoices(ctx, page, redDragon('IMAGE THEME UPDATED', [`Active: ${active.name}`, 'Choose another theme below.'], footer));
    } else {
      await socket.sendMessage(from, {
        text: redDragon('IMAGE THEME UPDATED', [
          `Active: ${active.name}`,
          'This selection is global for RedDragon artwork sent in private chats, groups, and supported channel posts.',
          'It changes the bot images, not each participant’s personal WhatsApp wallpaper or chat appearance.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
