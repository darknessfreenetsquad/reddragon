'use strict';

const { runGenericCommand, sendHelp } = require('../lib/pakidev-tools');

module.exports = {
  commands: ['paki', 'pakidev', 'pakihelp'],
  async run(ctx) {
    const command = String(ctx.command || '').toLowerCase();
    if (command === 'pakihelp') return sendHelp(ctx, Array.isArray(ctx.args) ? ctx.args.join(' ') : ctx.args);
    return runGenericCommand(ctx);
  }
};
