'use strict';

const { redDragon } = require('../../lib/response-style');
const { sendQuickReplyButtons } = require('../../lib/interactive-buttons');

module.exports = {
  commands: ['fake10'],
  async run(ctx) {
    const { socket, from, msg, footer, prefix = '.' } = ctx;
    const text = redDragon('BUTTON MESSAGE TEST', [
      'This is a test message with an interactive button.'
    ], footer);

    await sendQuickReplyButtons(socket, from, {
      text,
      title: 'RED DRAGON TEST',
      footer,
      buttons: [
        { label: 'TEST AGAIN', id: `${prefix}fake10` }
      ],
      quoted: msg
    });
  }
};
