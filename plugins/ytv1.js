'use strict';

const { redDragon } = require('../lib/response-style');
const { extractUrl, messageText, inspect, inspectionLines } = require('../lib/dfs-inspector');

module.exports = {
  commands: ['ytv1'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const url = extractUrl(Array.isArray(args) ? args.join(' ') : args, messageText(msg));
    if (!url || !/^https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\//i.test(url)) {
      await socket.sendMessage(from, { text: redDragon('YOUTUBE LINK INSPECTOR', [
        'Usage: .ytv1 <YouTube URL>',
        'This command checks public metadata; it does not download video.'
      ], footer) }, { quoted: msg });
      return;
    }
    await socket.sendMessage(from, { react: { text: '🔎', key: msg.key } }).catch(() => {});
    try {
      const data = await inspect(url, 'youtube');
      await socket.sendMessage(from, { text: redDragon('YOUTUBE LINK INSPECTION', inspectionLines(data, url), footer) }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('YOUTUBE INSPECTION FAILED', [error.message], footer) }, { quoted: msg });
    }
  }
};
