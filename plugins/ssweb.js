'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

function safeTarget(raw) {
  let target;
  try { target = new URL(raw); } catch { throw new Error('Enter a valid website URL.'); }
  if (!['http:', 'https:'].includes(target.protocol)) throw new Error('Only HTTP and HTTPS websites are supported.');
  if (target.username || target.password) throw new Error('URLs containing login credentials are not supported.');
  const host = target.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') ||
      /^(127\.|10\.|192\.168\.|169\.254\.)/.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host) || host === '::1') {
    throw new Error('Private/local network addresses are not supported.');
  }
  return target.toString();
}

module.exports = {
  commands: ['ssweb', 'ss', 'sswebf'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    try {
      const target = safeTarget(args?.[0] || '');
      await socket.sendMessage(from, { react: { text: '📸', key: msg.key } });
      const response = await axios.get('https://image.thum.io/get/fullpage/' + encodeURIComponent(target), {
        responseType: 'arraybuffer', timeout: 60000, maxContentLength: 12 * 1024 * 1024,
        headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'image/*' }
      });
      const buffer = Buffer.from(response.data || []);
      const mime = String(response.headers?.['content-type'] || '').split(';')[0].toLowerCase();
      if (!buffer.length || !mime.startsWith('image/')) throw new Error('Screenshot provider did not return an image.');
      await socket.sendMessage(from, { image: buffer, mimetype: mime, caption: redDragon('WEBSITE SCREENSHOT', [target], footer) }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('SCREENSHOT FAILED', [error.message], footer) }, { quoted: msg });
    }
  }
};
