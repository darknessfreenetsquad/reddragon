'use strict';

const os = require('os');
const { performance } = require('perf_hooks');
const { redDragon } = require('../lib/response-style');

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return 'Unavailable';
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / (1024 ** index)).toFixed(index === 0 ? 0 : 2)} ${units[index]}`;
}

function formatUptime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainder = total % 60;
  return `${days}d ${hours}h ${minutes}m ${remainder}s`;
}

module.exports = {
  // The existing .ping command in plugins/core.js owns the ping alias.
  commands: ['speed', 'velocidad', 'rapidez', 'velocity'],
  async run(ctx) {
    const { socket, from, msg, footer, isOwner } = ctx;

    if (!isOwner) {
      return socket.sendMessage(from, {
        text: redDragon('SPEED & SERVER STATUS', ['This command is available to the bot owner only.'], footer)
      }, { quoted: msg });
    }

    try {
      const started = performance.now();
      await socket.sendMessage(from, {
        text: redDragon('SPEED TEST', ['Measuring message-send latency...'], footer)
      }, { quoted: msg });
      const latency = Math.max(0, Math.round(performance.now() - started));

      const systemMemory = os.totalmem();
      const freeMemory = os.freemem();
      const processMemory = process.memoryUsage();
      const cpuCount = os.cpus().length;
      const lines = [
        `Message-send latency: ${latency} ms`,
        `Bot process uptime: ${formatUptime(process.uptime())}`,
        `System memory in use: ${formatBytes(systemMemory - freeMemory)} / ${formatBytes(systemMemory)}`,
        `System memory free: ${formatBytes(freeMemory)}`,
        `Node.js RSS: ${formatBytes(processMemory.rss)}`,
        `Node.js heap used: ${formatBytes(processMemory.heapUsed)} / ${formatBytes(processMemory.heapTotal)}`,
        `Node.js external memory: ${formatBytes(processMemory.external)}`,
        `Platform: ${os.platform()}`,
        `CPU cores: ${cpuCount}`
      ];

      await socket.sendMessage(from, {
        text: redDragon('SPEED & SERVER STATUS', lines, footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('Speed/status command failed:', error);
      await socket.sendMessage(from, {
        text: redDragon('SPEED TEST ERROR', ['The status check could not be completed. Try again shortly.'], footer)
      }, { quoted: msg });
    }
  }
};
