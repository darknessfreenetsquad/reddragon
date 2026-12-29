'use strict';

const { redDragon } = require('../lib/response-style');

function gamePicker(prefix) {
  return {
    name: 'single_select',
    buttonParamsJson: JSON.stringify({
      title: 'Choose a game',
      sections: [{
        title: 'AVAILABLE GROUP GAMES',
        rows: [
          { title: 'Truth', description: 'Answer a truth prompt', rowId: `${prefix}truth` },
          { title: 'Dare', description: 'Pick a lighthearted dare', rowId: `${prefix}dare` },
          { title: 'Rock, paper, scissors: rock', description: 'Play one round', rowId: `${prefix}rps rock` },
          { title: 'Rock, paper, scissors: paper', description: 'Play one round', rowId: `${prefix}rps paper` },
          { title: 'Rock, paper, scissors: scissors', description: 'Play one round', rowId: `${prefix}rps scissors` }
        ]
      }]
    })
  };
}

module.exports = {
  commands: ['multijuegos', 'juegos'],

  async run(ctx) {
    const { socket, from, msg, prefix = '.', footer, isGroup } = ctx;

    // The source is a group-games menu; preserve its group-only behavior.
    if (!isGroup) {
      await socket.sendMessage(from, {
        text: redDragon('MULTI-GAMES', ['This game menu is available in groups.'], footer)
      }, { quoted: msg });
      return;
    }

    // The target has no compatible per-group games-enabled flag or economy
    // fields in this plugin context, so this port only presents available games.
    await socket.sendMessage(from, {
      text: redDragon('MULTI-GAMES', [
        'Choose a game to play with the group.',
        'Available games: Truth, Dare, and Rock, Paper, Scissors.'
      ], footer),
      interactiveButtons: [gamePicker(prefix)]
    }, { quoted: msg });
  }
};
