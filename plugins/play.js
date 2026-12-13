'use strict';

const music = require('./music');

module.exports = {
  commands: ['play'],
  async run(ctx) {
    return music.runMusicCommand(ctx, { provider: 'audius', title: 'PLAY' });
  }
};
