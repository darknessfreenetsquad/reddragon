'use strict';

const { redDragon } = require('../lib/response-style');
const { extractUrl, messageText, inspect, inspectionLines } = require('../lib/dfs-inspector');

module.exports = {
  commands: ['download'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const url = extractUrl(Array.isArray(args) ? args.join(' ') : args, messageText(msg));
    if (!url) {
      await socket.sendMessage(from, { text: redDragon('LINK INSPECTOR', [
        'Usage: .download <YouTube, TikTok, Instagram, Facebook, X, Pinterest, or Reddit URL>',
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
      const data = await inspect(url);
      await socket.sendMessage(from, { text: redDragon('LINK INSPECTION', inspectionLines(data, url), footer) }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('INSPECTION FAILED', [error.message], footer) }, { quoted: msg });
    }
  }
};
