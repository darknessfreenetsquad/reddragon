'use strict';

const { redDragon } = require('../lib/response-style');

const RANK_TIERS = [
  ['Infinite Elite Global', '👑', '💎🏁'],
  ['Elite Global', '👑', '🏁'],
  ['Top Astral', '', '⚜️🔱'],
  ['Stellar', '', '☄️'],
  ['Legend', '', '🏆'],
  ['Legendary', '', '🛡️'],
  ['Super Pro', '', '🎩'],
  ['GataBot Pro', '', '😼'],
  ['Diamond', '', '💎'],
  ['Gold', '', '🏅'],
  ['Silver', '', '🔮'],
  ['Iron', '', '🦾'],
  ['Master', '', '⚒️'],
  ['Explorer', '', '🪓'],
  ['Apprentice', '', '🪚'],
  ['Novice', '', '🪤']
];

const TIER_LABELS = ['I', 'II', 'III', 'IV', 'V'];

module.exports = {
  commands: ['rol', 'rango', 'roles', 'rangos'],
  async run(ctx) {
    const { socket, from, msg, prefix = '.', footer = '' } = ctx;
    if (!socket || !from || !msg) return;

    const displayName = msg.pushName || 'You';
    const lines = [
      `Name: ${displayName}`,
      'Current rank: Not available; this bot does not expose the legacy RPG rank database.',
      'Rank ladder (highest to lowest):',
      ...RANK_TIERS.map(([name, lead, icon]) => {
        const rankNames = TIER_LABELS.map(tier => `${name} ${tier}`).join(' · ');
        return `${lead ? `${lead} ` : ''}${rankNames} ${icon}`;
      }),
      `Use ${prefix}rangos to view this list.`
    ];

    await socket.sendMessage(from, {
      text: redDragon('RANKS | ROLE LADDER', lines, footer)
    }, { quoted: msg });
  }
};
