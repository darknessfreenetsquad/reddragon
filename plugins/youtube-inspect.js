'use strict';

const dfsApi = require('../lib/dfs-api');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['ytvideo', 'ytaudio'],
  async run(ctx) {
    const { socket, from, msg, args, footer, command } = ctx;
    const url = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
    if (!url) {
      await socket.sendMessage(from, { text: redDragon(command === 'ytaudio' ? 'YOUTUBE AUDIO INFO' : 'YOUTUBE VIDEO INFO', [`Usage: .${command} <YouTube URL>`, 'The official API provides metadata only; it does not offer arbitrary media downloads.'], footer) }, { quoted: msg });
      return;
    }
    try {
      const { data } = await dfsApi.get('/api/v1/download/inspect', { url }, { protectedRoute: false });
      const lines = [
        data.title ? `Title: ${data.title}` : 'Title metadata is unavailable for this URL.',
        data.uploader ? `Channel: ${data.uploader}` : '',
        `URL: ${data.canonicalUrl || url}`,
        data.mediaDownload?.message || 'Media downloads are unavailable through the documented API.'
      ].filter(Boolean);
      await socket.sendMessage(from, { text: redDragon(command === 'ytaudio' ? 'YOUTUBE AUDIO INFO' : 'YOUTUBE VIDEO INFO', lines, footer) }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('YOUTUBE INSPECTION ERROR', [error.message], footer) }, { quoted: msg });
    }
  }
};
