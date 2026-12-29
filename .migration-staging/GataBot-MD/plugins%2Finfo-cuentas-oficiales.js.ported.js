'use strict';

const { redDragon } = require('../lib/response-style');

const commands = [
  'cuentasoficiales',
  'gataig',
  'cuentasgb',
  'cuentagb',
  'accounts',
  'gataaccounts',
  'account',
  'iggata',
  'cuentasdegata',
  'cuentasdegatabot',
  'cuentagatabot',
  'cuentasgatabot'
];

function configuredUrl(accounts, key) {
  const value = accounts && accounts[key];
  if (typeof value !== 'string') return null;

  const url = value.trim();
  return /^https?:\/\/\S+$/i.test(url) ? url : null;
}

module.exports = {
  commands,

  async run(ctx) {
    const { socket, from, msg, prefix = '.', footer = '' } = ctx;
    if (!socket || !from) return;

    const accounts = ctx.config && ctx.config.officialAccounts;
    const socialLinks = [
      ['GitHub', 'github'],
      ['Instagram support', 'instagram'],
      ['YouTube', 'youtube'],
      ['Facebook', 'facebook']
    ];

    const lines = [
      'Official RED DRAGON DFS accounts:',
      ...socialLinks.map(([label, key]) => {
        const url = configuredUrl(accounts, key);
        return `*${label}:* ${url || 'Not configured'}`;
      }),
      '',
      'For questions or suggestions, contact us on Instagram.',
      `Navigation: ${prefix}grupos | #owner | ${prefix}menu`
    ];

    const text = redDragon('OFFICIAL ACCOUNTS', lines, footer);
    await socket.sendMessage(from, { text }, msg ? { quoted: msg } : undefined);
  }
};
