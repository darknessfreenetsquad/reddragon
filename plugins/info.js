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
  uuid: ['Generate a random UUID version 4.', '.uuid', 'Creates a UUID locally.'],
  json: ['Validate and pretty-print JSON.', '.json <JSON text>', 'Example: .json {"name":"RedDragon"}'],
  urlencode: ['Encode or decode URL text.', '.urlencode encode <text> or .urlencode decode <encoded text>', 'Example: .urlencode encode hello world'],
  rot13: ['Apply the ROT13 letter substitution.', '.rot13 <text>', 'Run it again to reverse the result.'],
  binary: ['Convert text to 8-bit binary or binary back to text.', '.binary encode <text> or .binary decode <8-bit groups>', 'Example: .binary encode Hello'],
  timestamp: ['Convert a Unix timestamp to UTC and ISO dates.', '.timestamp <seconds or milliseconds>', 'Example: .timestamp 1735689600'],
  percentage: ['Calculate a percentage or find what percentage one number is of another.', '.percentage 15% of 200 or .percentage of 30 150', 'Examples return 30 or 20%.'],
  wordcount: ['Count words, characters, sentences and lines.', '.wordcount <text>', 'Example: .wordcount RedDragon is online!'],
  color: ['Convert HEX or RGB color values and show HSL.', '.color <HEX or RGB>', 'Examples: .color #12ABEF or .color rgb(18,171,239)'],
  random: ['Generate a cryptographically random whole number in a range.', '.random <minimum> <maximum>', 'Example: .random 1 100'],
  quote: ['Send a random original RedDragon motivational quote.', '.quote', 'Quotes are stored locally.']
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
