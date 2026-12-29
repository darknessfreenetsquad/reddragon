'use strict';

const fs = require('fs');
const path = require('path');

function firstExistingFile(candidates) {
  return candidates.find(candidate => fs.existsSync(candidate));
}

// Support this staged location and the normal project/plugins installation location.
const RESPONSE_STYLE_PATH = firstExistingFile([
  path.resolve(__dirname, '..', 'lib', 'response-style.js'),
  path.resolve(__dirname, '..', '..', 'lib', 'response-style.js')
]);
if (!RESPONSE_STYLE_PATH) throw new Error('The REDDRAGON response-style helper is unavailable.');
const PROJECT_ROOT = path.dirname(path.dirname(RESPONSE_STYLE_PATH));
const PLUGINS_DIR = path.join(PROJECT_ROOT, 'plugins');
const { redDragon } = require(RESPONSE_STYLE_PATH);
const MAX_SOURCE_CHARS = 12000;
const MAX_SUGGESTIONS = 12;

function editDistance(left, right) {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let row = 1; row <= left.length; row += 1) {
    let diagonal = previous[0];
    previous[0] = row;
    for (let column = 1; column <= right.length; column += 1) {
      const above = previous[column];
      const substitutionCost = left[row - 1] === right[column - 1] ? 0 : 1;
      previous[column] = Math.min(
        previous[column] + 1,
        previous[column - 1] + 1,
        diagonal + substitutionCost
      );
      diagonal = above;
    }
  }
  return previous[right.length];
}

function scoreMatch(query, name) {
  if (name === query) return 1000;
  const position = name.indexOf(query);
  if (position !== -1) return 700 - position;
  const distance = editDistance(query, name);
  return 500 - distance;
}

function listPluginFiles() {
  return fs.readdirSync(PLUGINS_DIR, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.js'))
    .map(entry => ({ name: entry.name.slice(0, -3), filename: entry.name }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

function formatReply(title, lines, footer) {
  return redDragon(title, lines, footer || '');
}

module.exports = {
  commands: ['getplugin', 'gp'],
  async run(ctx) {
    const { socket, from, msg, args, prefix = '.', footer, isOwner } = ctx;
    const reply = async (title, lines) => socket.sendMessage(from, {
      text: formatReply(title, lines, footer)
    }, { quoted: msg });

    if (!isOwner) {
      await reply('PLUGIN SOURCE', ['Owner only.']);
      return;
    }

    const query = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim().toLowerCase();
    if (!query) {
      await reply('PLUGIN SOURCE', [
        'Enter a plugin name to search.',
        `Usage: ${prefix}getplugin <name>`,
        `Example: ${prefix}getplugin menu`
      ]);
      return;
    }

    let plugins;
    try {
      plugins = listPluginFiles();
    } catch (error) {
      console.error('[GETPLUGIN] Could not list plugin files:', error.message);
      await reply('PLUGIN SOURCE', ['Plugin files could not be read.']);
      return;
    }

    if (!plugins.length) {
      await reply('PLUGIN SOURCE', ['No plugin files were found.']);
      return;
    }

    const ranked = plugins
      .map(plugin => ({ ...plugin, score: scoreMatch(query, plugin.name.toLowerCase()) }))
      .sort((left, right) => right.score - left.score || left.name.localeCompare(right.name));
    const match = ranked[0];

    if (!match || match.score < 0) {
      await reply('PLUGIN NOT FOUND', [
        `No plugin matched: ${query}`,
        'Available plugins:',
        ranked.slice(0, MAX_SUGGESTIONS).map(plugin => plugin.name).join(', ')
      ]);
      return;
    }

    // Only use a basename from the directory listing; never accept a user-supplied path.
    const filePath = path.join(PLUGINS_DIR, match.filename);
    if (path.dirname(filePath) !== PLUGINS_DIR) {
      await reply('PLUGIN SOURCE', ['The selected plugin path is not allowed.']);
      return;
    }

    try {
      const source = fs.readFileSync(filePath, 'utf8');
      const shownSource = source.length > MAX_SOURCE_CHARS
        ? `${source.slice(0, MAX_SOURCE_CHARS)}\n\n[Source truncated at ${MAX_SOURCE_CHARS} characters.]`
        : source;
      await reply('PLUGIN SOURCE', [
        `File: ${match.filename}`,
        `\`\`\`javascript\n${shownSource}\n\`\`\``
      ]);
    } catch (error) {
      console.error('[GETPLUGIN] Could not read plugin file:', error.message);
      await reply('PLUGIN SOURCE', [`Could not read ${match.filename}.`]);
    }
  }
};
