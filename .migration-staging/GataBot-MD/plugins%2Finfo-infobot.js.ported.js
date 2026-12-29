'use strict';

const os = require('os');
const { performance } = require('perf_hooks');
const { redDragon } = require('../lib/response-style');

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return 'Unavailable';
  if (bytes < 1024) return `${bytes} B`;

  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = units[0];
  for (let index = 1; value >= 1024 && index < units.length; index += 1) {
    value /= 1024;
    unit = units[index];
  }
  return `${value.toFixed(2)} ${unit}`;
}

function formatUptime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainingSeconds = total % 60;
  return days
    ? `${days}d ${hours}h ${minutes}m ${remainingSeconds}s`
    : `${hours}h ${minutes}m ${remainingSeconds}s`;
}

module.exports = {
  commands: ['infobot', 'informacionbot', 'infogata', 'informaciongata'],

  async run(ctx) {
    const { socket, from, msg, prefix = '.', footer } = ctx;
    const startedAt = performance.now();
    const memory = process.memoryUsage();
    const totalMemory = os.totalmem();
    const freeMemory = os.freemem();
    const cpuCount = os.cpus()?.length || 0;
    const latency = (performance.now() - startedAt).toFixed(3);

    const lines = [
      `Prefix: ${prefix}`,
      `Uptime: ${formatUptime(process.uptime())}`,
      `Local handler latency: ${latency} ms`,
      `Runtime: Node.js ${process.version}`,
      `System: ${os.platform()} ${os.release()} (${os.arch()})`,
      `CPU cores: ${cpuCount || 'Unavailable'}`,
      `Process memory: ${formatBytes(memory.rss)} resident`,
      `JavaScript heap: ${formatBytes(memory.heapUsed)} used of ${formatBytes(memory.heapTotal)}`,
      `System memory: ${formatBytes(totalMemory - freeMemory)} used of ${formatBytes(totalMemory)}`
    ];

    await socket.sendMessage(from, {
      text: redDragon('BOT INFORMATION', lines, footer)
    }, { quoted: msg });
  }
};
