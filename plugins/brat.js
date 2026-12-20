'use strict';

const sharp = require('sharp');
const { redDragon } = require('../lib/response-style');

function escapeXml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]);
}

function wrapText(value, maxChars, maxLines) {
  const words = value.trim().split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? line + ' ' + word : word;
    if (next.length > maxChars && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = lines[maxLines - 1].slice(0, Math.max(0, maxChars - 1)) + '…';
  }
  return lines;
}

async function makeBrat(text) {
  const lines = wrapText(text, 18, 6);
  const fontSize = lines.length > 4 ? 48 : 58;
  const startY = 500 - ((lines.length - 1) * fontSize * 0.58);
  const content = lines.map((line, index) =>
    '<text x="512" y="' + Math.round(startY + index * fontSize * 1.12) + '" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="' + fontSize + '" font-weight="900" fill="#111111">' + escapeXml(line) + '</text>'
  ).join('');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="#8ACE00"/>' + content + '</svg>';
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function makeComment(name, text) {
  const lines = wrapText(text, 38, 5);
  const commentLines = lines.map((line, index) =>
    '<text x="190" y="' + (390 + index * 48) + '" font-family="Arial, Helvetica, sans-serif" font-size="34" fill="#222">' + escapeXml(line) + '</text>'
  ).join('');
  const initial = escapeXml((name.trim()[0] || 'U').toUpperCase());
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="620"><rect width="1100" height="620" fill="#fff"/><circle cx="105" cy="115" r="54" fill="#d8e5f5"/><text x="105" y="130" text-anchor="middle" font-family="Arial" font-size="48" font-weight="700" fill="#31506f">' + initial + '</text><text x="190" y="105" font-family="Arial, Helvetica, sans-serif" font-size="38" font-weight="700" fill="#111">' + escapeXml(name) + '</text><text x="190" y="150" font-family="Arial" font-size="25" fill="#777">@' + escapeXml(name.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24) || 'user') + ' · 1 day ago</text>' + commentLines + '<text x="190" y="555" font-family="Arial" font-size="24" fill="#777">♡  Reply   ↗ Share</text></svg>';
  return sharp(Buffer.from(svg)).png().toBuffer();
}

module.exports = {
  commands: ['brat', 'ytcomment'],
  async run(ctx) {
    const { socket, from, msg, command, args = [], footer } = ctx;
    const input = args.join(' ').trim();
    try {
      if (command === 'brat') {
        if (!input) {
          await socket.sendMessage(from, { text: redDragon('BRAT TEXT', ['Usage: .brat <text>', 'Example: .brat RED XMD IS ONLINE'], footer) }, { quoted: msg });
          return;
        }
        if (input.length > 110) throw new Error('Keep the text under 110 characters.');
        const image = await makeBrat(input);
        await socket.sendMessage(from, { image, mimetype: 'image/png', fileName: 'red-brat.png', caption: redDragon('BRAT', ['Created locally by RED XMD.'], footer) }, { quoted: msg });
        return;
      }

      const split = input.split('|');
      if (split.length < 2 || !split[0].trim() || !split.slice(1).join('|').trim()) {
        await socket.sendMessage(from, { text: redDragon('YOUTUBE COMMENT IMAGE', ['Usage: .ytcomment <name> | <comment>', 'Example: .ytcomment RedDragon | This bot is amazing!'], footer) }, { quoted: msg });
        return;
      }
      const name = split.shift().trim().slice(0, 32);
      const comment = split.join('|').trim();
      if (comment.length > 180) throw new Error('Keep the comment under 180 characters.');
      const image = await makeComment(name, comment);
      await socket.sendMessage(from, { image, mimetype: 'image/png', fileName: 'youtube-comment.png', caption: redDragon('YOUTUBE COMMENT', ['Created locally by RED XMD. This is a mock-up, not a real YouTube comment.'], footer) }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('IMAGE TOOL ERROR', [error.message || 'Could not create the image.'], footer) }, { quoted: msg });
    }
  }
};
