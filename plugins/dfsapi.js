'use strict';

const dfsApi = require('../lib/dfs-api');
const { redDragon } = require('../lib/response-style');

function summarizeModules(payload) {
  const source = payload?.modules ?? payload?.data?.modules ?? payload?.data ?? payload;
  if (Array.isArray(source)) {
    return source.slice(0, 18).map(item => {
      if (typeof item === 'string') return item;
      const name = item?.name || item?.id || item?.key || 'Unnamed module';
      const status = item?.status || (item?.enabled === false ? 'disabled' : 'listed');
      return name + ' [' + status + ']';
    });
  }
  if (source && typeof source === 'object') {
    return Object.entries(source).slice(0, 18).map(([name, value]) => {
      const status = value?.status || (value?.enabled === false ? 'disabled' : 'listed');
      return name + ' [' + status + ']';
    });
  }
  return ['Backend responded, but its module list format was not recognized.'];
}

module.exports = {
  commands: ['dfsapi'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    await socket.sendMessage(from, { react: { text: '🔌', key: msg.key } }).catch(() => {});
    try {
      const [health, modules] = await Promise.all([
        dfsApi.health(),
        dfsApi.modules()
      ]);
      const lines = [
        'Backend: reachable',
        'Health endpoint: JSON received',
        'Modules endpoint: JSON received',
        ...summarizeModules(modules)
      ];
      await socket.sendMessage(from, {
        text: redDragon('DFS API CONNECTION', lines, footer)
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('DFS API CONNECTION FAILED', [
          error.message,
          'Check DFS_API_BASE_URL and DFS_BOT_API_KEY in the bot hosting environment.'
        ], footer)
      }, { quoted: msg });
    }
  }
};
