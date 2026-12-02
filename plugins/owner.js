'use strict';

const OWNER_NUMBER = '27634988678';
const OWNER_CARD_NAME = 'ʀᴇᴅᴅʀᴀɢᴏɴ ᴅғs | ᴏᴡɴᴇʀ & ᴅᴇᴠ';

module.exports = {
  commands: ['owner'],
  async run(ctx) {
    const { socket, from, msg } = ctx;
    const vcard = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      \`FN:\${OWNER_CARD_NAME}\`,
      'ORG:RED DRAGON DFS;',
      \`TEL;type=CELL;type=VOICE;waid=\${OWNER_NUMBER}:+\${OWNER_NUMBER}\`,
      'END:VCARD'
    ].join('\n');

    await socket.sendMessage(from, {
      contacts: {
        displayName: OWNER_CARD_NAME,
        contacts: [{ displayName: OWNER_CARD_NAME, vcard }]
      }
    }, { quoted: msg });
  }
};
