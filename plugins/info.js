'use strict';

const { loadPlugins } = require('../plugin-loader');
const { redDragon } = require('../lib/response-style');

const HELP = {
  info: ['Show instructions for a command.', '.info <command>', 'Example: .info brat'],
  brat: ['Create a Brat-style green text image.', '.brat <text>', 'Example: .brat RED XMD IS ONLINE'],
  ytcomment: ['Create a mock YouTube-style comment image. It is not posted to YouTube.', '.ytcomment <name> | <comment>', '.ytcomment RedDragon | This bot is amazing!'],
  tovideo: ['Convert a replied-to video into MP4 format.', 'Reply to a video and send .tovideo', 'Input limit: 20 MB. Output limit: 64 MB.'],
  dice: ['Roll a random dice.', '.dice [sides]', 'Example: .dice 20 (2 to 100 sides)'],
  flip: ['Flip a virtual coin.', '.flip', 'Returns Heads or Tails.'],
  choose: ['Pick one option at random.', '.choose <option 1> | <option 2> | ...', 'Example: .choose Pizza | Burger | KFC'],
  password: ['Generate a random password locally.', '.password <length>', 'Example: .password 20 (8 to 64 characters)'],
  hash: ['Create a SHA-256 hash from text.', '.hash <text>', 'Example: .hash RED XMD'],
  base64: ['Encode text or decode Base64.', '.base64 encode <text> or .base64 decode <base64>', 'Example: .base64 encode RED XMD'],
  uuid: ['Generate a random UUID version 4.', '.uuid', 'Creates a UUID locally.']
};

module.exports = {
  commands: ['info'],
  async run(ctx) {
    const { socket, from, msg, args = [], footer, prefix = '.' } = ctx;
    const requested = String(args[0] || '').toLowerCase().replace(/^\./, '');
    if (!requested) {
      await socket.sendMessage(from, { text: redDragon('COMMAND INFO', ['Usage: ' + prefix + 'info <command>', 'Example: ' + prefix + 'info brat', 'Try .info dice, .info base64, or .info tovideo.'], footer) }, { quoted: msg });
      return;
    }
    const plugin = loadPlugins().get(requested);
    if (!plugin) {
      await socket.sendMessage(from, { text: redDragon('COMMAND INFO', ['Unknown command: ' + requested, 'Use ' + prefix + 'menu to see available commands.'], footer) }, { quoted: msg });
      return;
    }
    const details = HELP[requested];
    if (!details) {
      const aliases = plugin.commands.filter(alias => alias !== requested);
      await socket.sendMessage(from, { text: redDragon('COMMAND INFO', [
        'Command: ' + prefix + requested,
        'This command is registered in RED XMD.',
        aliases.length ? 'Aliases: ' + aliases.map(alias => prefix + alias).join(', ') : 'No aliases.',
        'Detailed usage has not been added yet.'
      ], footer) }, { quoted: msg });
      return;
    }
    await socket.sendMessage(from, { text: redDragon('COMMAND INFO: ' + requested.toUpperCase(), [
      details[0],
      'Usage: ' + details[1],
      details[2],
      'More commands: ' + prefix + 'menu'
    ], footer) }, { quoted: msg });
  }
};
