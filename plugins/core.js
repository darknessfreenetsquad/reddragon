'use strict';

const { redDragon } = require('../lib/theme');
const { getImageUrl, getActiveImageTheme } = require('../lib/image-themes');
const fs = require('fs');
const path = require('path');
const localStore = require('../local-store');
const AUTO_PATH = path.join(localStore.DATA_DIR, 'auto.json');
function getAuto() { try { return JSON.parse(fs.readFileSync(AUTO_PATH, 'utf8')); } catch { return { typing: false, recording: false, vv: false, caption: '' }; } }
function setAuto(value) { fs.mkdirSync(localStore.DATA_DIR, { recursive: true }); fs.writeFileSync(AUTO_PATH, JSON.stringify(value, null, 2)); }

async function sendWithTimeout(socket, jid, message, options, timeoutMs = 5000) {
  let timer;
  try {
    return await Promise.race([
      socket.sendMessage(jid, message, options),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Message send timed out')), timeoutMs); })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  commands: ['alive', 'ping', 'uptime', 'auto'],
  async run(ctx) {
    const { socket, msg, from, command, footer, ownerName, botName, getUptime } = ctx;
    if (command === 'auto') {
      if (!ctx.isOwner) return socket.sendMessage(from, { text: redDragon('AUTO SETTINGS', ['Owner only.'], footer) }, { quoted: msg });
      const auto = getAuto();
      const key = String(ctx.args?.[0] || '').toLowerCase();
      const value = String(ctx.args?.[1] || '').toLowerCase();
      if (key === 'caption') { auto.caption = ctx.args.slice(1).join(' ').trim(); setAuto(auto); return socket.sendMessage(from, { text: redDragon('AUTO CAPTION', ['Caption saved:', auto.caption || '(empty)'], footer) }, { quoted: msg }); }
      if (!['typing', 'recording', 'vv'].includes(key) || !['on', 'off'].includes(value)) return socket.sendMessage(from, { text: redDragon('AUTO SETTINGS', [`Typing: ${auto.typing ? 'ON' : 'OFF'}`, `Recording: ${auto.recording ? 'ON' : 'OFF'}`, `VV: ${auto.vv ? 'ON' : 'OFF'}`, 'Usage: .auto typing on|off', '.auto recording on|off', '.auto vv on|off', '.auto caption <text>'], footer) }, { quoted: msg });
      auto[key] = value === 'on'; setAuto(auto); return socket.sendMessage(from, { text: redDragon('AUTO SETTINGS', [`${key} ${value.toUpperCase()}.`], footer) }, { quoted: msg });
    }
    if (command === 'ping') {
      const started = Date.now();
      await socket.sendMessage(from, { react: { text: '⏳', key: msg.key } });
      const latency = Date.now() - started;
      const speed = latency < 100 ? 'Excellent' : latency < 300 ? 'Good' : 'Slow';
      const theme = getActiveImageTheme()?.name || 'Redragon';
      const pong = redDragon('PONG', [`Latency: ${latency}ms`, `Speed: ${speed}`, `Image Theme: ${theme}`], footer);
      try {
        await sendWithTimeout(socket, from, { image: { url: getImageUrl('ping') }, caption: pong }, { quoted: msg });
      } catch (error) {
        console.error('Ping artwork failed; sending text fallback:', error.message);
        await sendWithTimeout(socket, from, { text: pong }, { quoted: msg });
      }
      return;
    }

    const uptime = getUptime();
    const hours = Math.floor(uptime / 3600);
    const minutes = Math.floor((uptime % 3600) / 60);
    const seconds = Math.floor(uptime % 60);
    const imageTheme = getActiveImageTheme();
    const online = redDragon('BOT ONLINE', [`Bot: ${botName}`, `Owner: ${ownerName || 'Red Dragon'}`, `Uptime: ${hours}h ${minutes}m ${seconds}s`, 'Status: Active', 'Region: South Africa', `Image Theme: ${imageTheme.name}`], footer);
    try {
      await sendWithTimeout(socket, from, { image: { url: getImageUrl('welcome') }, caption: online }, { quoted: msg });
    } catch (error) {
      console.error('Alive artwork failed; sending text fallback:', error.message);
      await sendWithTimeout(socket, from, { text: online }, { quoted: msg });
    }
  }
};
