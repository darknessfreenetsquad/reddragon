'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

module.exports = {
  commands: ['country', 'countryinfo'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const query = args.join(' ').trim();
    if (!query) {
      await socket.sendMessage(from, {
        text: redDragon('COUNTRY INFO', [
          'Usage: .country <country>',
          'Example: .country South Africa'
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      await socket.sendMessage(from, { react: { text: '🌍', key: msg.key } });
      const response = await axios.get(
        `https://restcountries.com/v3.1/name/${encodeURIComponent(query)}`,
        {
          params: { fields: 'name,capital,region,subregion,population,currencies,languages,flags,cca2' },
          timeout: 12000
        }
      );
      const country = response.data?.[0];
      if (!country) throw new Error('Country not found. Check the spelling and try again.');

      const currencies = Object.values(country.currencies || {})
        .map(item => `${item.name || 'Currency'} (${item.symbol || 'no symbol'})`)
        .join(', ') || 'Not listed';
      const languages = Object.values(country.languages || {}).join(', ') || 'Not listed';
      const lines = [
        `Name: ${country.name?.common || query}`,
        `Official: ${country.name?.official || 'Not listed'}`,
        `Capital: ${(country.capital || []).join(', ') || 'Not listed'}`,
        `Region: ${[country.region, country.subregion].filter(Boolean).join(' / ') || 'Not listed'}`,
        `Population: ${Number(country.population || 0).toLocaleString('en-US')}`,
        `Currency: ${currencies}`,
        `Languages: ${languages}`,
        `Country code: ${country.cca2 || 'N/A'}`
      ];
      await socket.sendMessage(from, {
        text: redDragon('COUNTRY PROFILE', lines, footer)
      }, { quoted: msg });
    } catch (error) {
      const detail = error.response?.status === 404
        ? 'Country not found. Check the spelling.'
        : error.response?.status
          ? `Country provider returned HTTP ${error.response.status}.`
          : (error.code === 'ECONNABORTED' ? 'Country provider timed out. Try again.' : error.message);
      await socket.sendMessage(from, {
        text: redDragon('COUNTRY ERROR', [detail, 'Example: .country South Africa'], footer)
      }, { quoted: msg });
    }
  }
};
