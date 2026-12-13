'use strict';

const { redDragon } = require('../lib/response-style');
const { extractUrl, messageText, inspect, inspectionLines } = require('../lib/dfs-inspector');

const providers = [
  { platform: 'facebook', aliases: ['fb', 'facebook'], label: 'Facebook' },
  { platform: 'instagram', aliases: ['instagram', 'ig'], label: 'Instagram' },
  { platform: 'tiktok', aliases: ['tiktok', 'tt'], label: 'TikTok' },
  { platform: 'x', aliases: ['twitter', 'tw'], label: 'X' },
  { platform: 'pinterest', aliases: ['pinterest', 'pin'], label: 'Pinterest' },
  { platform: 'reddit', aliases: ['reddit', 'rd'], label: 'Reddit' }
];
const commands = providers.flatMap(provider => provider.aliases);

function findProvider(command) {
  return providers.find(provider => provider.aliases.includes(String(command || '').toLowerCase()));
}

module.exports = {
  commands,
  findProvider,
  extractUrl,
  async run(ctx) {
    const { socket, from, msg, command, args, footer } = ctx;
    const provider = findProvider(command);
    if (!provider) return;
    const url = extractUrl(Array.isArray(args) ? args.join(' ') : args, messageText(msg));
    if (!url) {
      await socket.sendMessage(from, { text: redDragon(`${provider.label.toUpperCase()} LINK INSPECTOR`, [
        `Usage: .${command} <${provider.label} URL>`,
        'This command checks public URL metadata; it does not download media.'
      ], footer) }, { quoted: msg });
      return;
    }
    let parsed;
    try { parsed = new URL(url); } catch {}
    if (!parsed || !['http:', 'https:'].includes(parsed.protocol)) {
      await socket.sendMessage(from, { text: redDragon('INVALID URL', ['Use a complete http or https link.'], footer) }, { quoted: msg });
      return;
    }
    await socket.sendMessage(from, { react: { text: '🔎', key: msg.key } }).catch(() => {});
    try {
      const data = await inspect(url, provider.platform);
      await socket.sendMessage(from, { text: redDragon(`${provider.label.toUpperCase()} LINK INSPECTION`, inspectionLines(data, url), footer) }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon(`${provider.label.toUpperCase()} INSPECTION FAILED`, [error.message], footer) }, { quoted: msg });
    }
  }
};
