'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['drivefolder'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const raw = args[0] || '';
    let parsed;
    try { parsed = new URL(raw); } catch (_) { parsed = null; }
    if (!parsed || !['drive.google.com', 'docs.google.com'].includes(parsed.hostname.toLowerCase())) {
      await socket.sendMessage(from, { text: redDragon('DRIVE FOLDER', ['Usage: .drivefolder <Google Drive folder URL>', 'Only public Google Drive folder links are supported.'], footer) }, { quoted: msg });
      return;
    }
    if (!/\/folders\//i.test(parsed.pathname)) {
      await socket.sendMessage(from, { text: redDragon('DRIVE FOLDER', ['That link does not appear to be a folder URL.'], footer) }, { quoted: msg });
      return;
    }
    try {
      const { data: html } = await axios.get(parsed.toString(), {
        timeout: 20000, maxContentLength: 5 * 1024 * 1024,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RED-XMD/1.0)', Accept: 'text/html' },
        responseType: 'text', maxRedirects: 3
      });
      const source = String(html || '').replace(/\\u003d/g, '=').replace(/\\u0026/g, '&').replace(/\\\//g, '/');
      const ids = [...new Set([...source.matchAll(/https?:\\?\/\\?\/drive\\.google\\.com\\?\/(?:file\\?\/\\?\/d\\?\/|drive\\?\/folders\\?\/)([A-Za-z0-9_-]{10,})/g)].map(m => m[0].replace(/\\\\/g, '')))].slice(0, 40);
      const folderIds = [...new Set([...source.matchAll(/(?:drive\\.google\\.com\\/drive\\/folders\\/)([A-Za-z0-9_-]{10,})/g)].map(m => m[1]))];
      const fileIds = [...new Set([...source.matchAll(/(?:drive\\.google\\.com\\/file\\/d\\/)([A-Za-z0-9_-]{10,})/g)].map(m => m[1]))];
      const links = [
        ...folderIds.map(id => 'Folder: https://drive.google.com/drive/folders/' + id),
        ...fileIds.map(id => 'File: https://drive.google.com/file/d/' + id + '/view')
      ];
      if (!links.length) throw new Error('No public file links were found. The folder may be private or Google may have changed its page.');
      await socket.sendMessage(from, { text: redDragon('GOOGLE DRIVE FOLDER', ['Found ' + links.length + ' public link(s).', ...links.slice(0, 30)], footer) }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('DRIVE FOLDER SEARCH FAILED', [error.message], footer) }, { quoted: msg });
    }
  }
};
