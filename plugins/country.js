'use strict';

const dfsApi = require('../lib/dfs-api');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['country', 'countryinfo'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const query = args.join(' ').trim();
    if (!query) {
      await socket.sendMessage(from, { text: redDragon('COUNTRY INFO', ['Usage: .country <country>', 'Example: .country South Africa'], footer) }, { quoted: msg });
      return;
    }
    try {
      await socket.sendMessage(from, { react: { text: '🌍', key: msg.key } });
      const { data } = await dfsApi.get('/api/v1/bot/country', { q: query });
      const country = data.country || {};
      const currencies = Object.values(country.currencies || {}).map(item => `${item.name || 'Currency'} (${item.symbol || 'no symbol'})`).join(', ') || 'Not listed';
      const languages = Object.values(country.languages || {}).join(', ') || 'Not listed';
      const lines = [
        `Name: ${country.name || query}`, `Official: ${country.officialName || 'Not listed'}`,
        `Capital: ${(country.capital || []).join(', ') || 'Not listed'}`,
        `Region: ${[country.region, country.subregion].filter(Boolean).join(' / ') || 'Not listed'}`,
        `Population: ${Number(country.population || 0).toLocaleString('en-US')}`,
        `Currency: ${currencies}`, `Languages: ${languages}`, `Country code: ${country.code || 'N/A'}`,
        'Source: REST Countries via DFS API'
      ];
      await socket.sendMessage(from, { text: redDragon('COUNTRY PROFILE', lines, footer) }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('COUNTRY ERROR', [error.message || 'DFS country service is unavailable.', 'Example: .country South Africa'], footer) }, { quoted: msg });
    }
  }
};
