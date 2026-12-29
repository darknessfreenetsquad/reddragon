'use strict';

const { redDragon } = require('../lib/response-style');

const COLLECTION_RATING = 'Very High 80%–100%';

module.exports = {
  commands: ['colección', 'coleccion', 'inforpg', 'collection'],

  async run(ctx) {
    const text = redDragon('RPG Collection', [COLLECTION_RATING]);
    await ctx.socket.sendMessage(ctx.from, { text }, { quoted: ctx.msg });
  }
};

// The source also claimed the generic `set` alias; it is intentionally omitted
// to avoid collisions with unrelated bot commands. This plugin only displays
// the source's fixed RPG utility rating; its other category fields were unused.
