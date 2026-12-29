'use strict';

// Optional REDDRAGON formatter. This path resolves when the plugin is installed
// under the project's active plugins/ directory; staging remains self-contained.
let redDragon;
try {
  ({ redDragon } = require('../lib/response-style'));
} catch {
  redDragon = null;
}

const commands = ['dashboard'];

function collectStats(ctx) {
  // The target loader context does not promise a stats field, so retain
  // compatibility with the source bot's global database when it is present.
  const stats = ctx.stats || global.db?.data?.stats;
  if (!stats || typeof stats !== 'object' || Array.isArray(stats)) return [];

  const plugins = ctx.plugins || global.plugins || {};
  return Object.entries(stats)
    .map(([key, value]) => {
      const plugin = plugins[key];
      const help = Array.isArray(plugin?.help) ? plugin.help.join(', ') : plugin?.help;
      const name = String(help || key);
      if (/exec/.test(name)) return null;

      const total = Number(value?.total);
      if (!Number.isFinite(total)) return null;
      return { name, total };
    })
    .filter(Boolean)
    .sort((a, b) => b.total - a.total)
    .slice(0, 10);
}

function fallbackFormat(lines) {
  return [
    '╭─ׁ━❍─↻RED XMD↺─❍━╮',
    ...lines.map(line => `┃  ⌬ ${line}`),
    '╰┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄╯',
    '┃  © ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs',
    '╰─ׁ━❍─↻RED XMD↺─❍━╯'
  ].join('\n');
}

async function run(ctx) {
  const rows = collectStats(ctx);
  const lines = rows.length
    ? rows.map(({ name, total }, index) => `${index + 1}. ${name} — ${total} uses`)
    : ['No command-usage statistics are available yet.'];

  let text;
  if (typeof redDragon === 'function') {
    try {
      text = redDragon('Most-used commands', lines, ctx.footer || '');
    } catch {
      // Keep the informational command usable if optional theme formatting fails.
      text = fallbackFormat(['Most-used commands', ...lines]);
    }
  } else {
    text = fallbackFormat(['Most-used commands', ...lines]);
  }

  if (!ctx.socket || typeof ctx.socket.sendMessage !== 'function' || !ctx.from) {
    throw new TypeError('Dashboard requires ctx.socket.sendMessage and ctx.from.');
  }
  const options = ctx.msg ? { quoted: ctx.msg } : undefined;
  await ctx.socket.sendMessage(ctx.from, { text }, options);
}

module.exports = { commands, run };
