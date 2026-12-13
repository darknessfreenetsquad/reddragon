'use strict';

const music = require('./music');

module.exports = {
  commands: ['song'],
  async run(ctx) {
    return music.runMusicCommand(ctx, { provider: 'audius', title: 'SONG' });
  }
};
