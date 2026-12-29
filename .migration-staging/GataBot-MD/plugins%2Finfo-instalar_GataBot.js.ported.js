'use strict';

const { redDragon } = require('../lib/response-style');

const COMMANDS = [
  'instalarbot',
  'instalargatabot',
  'instalargata',
  'procesobot',
  'botproceso',
  'procesodelbot',
  'botinstall',
  'installbot'
];

const REPOSITORY = 'https://github.com/GataNina-Li/GataBot-MD';
const INSTALL_SCRIPT = 'https://raw.githubusercontent.com/GataNina-Li/GataBot-MD/master/gata.sh';
const HEROKU_TEMPLATE = `https://heroku.com/deploy?template=${REPOSITORY}`;

module.exports = {
  commands: COMMANDS,

  async run(ctx) {
    const { socket, from, msg, footer, prefix = '.' } = ctx;
    const lines = [
      `Run this guide with: ${prefix}${COMMANDS[0]}`,
      'These are the original GataBot-MD installation notes, not a REDDRAGON installer.',
      '',
      'TERMUX INSTALLATION',
      '1. Grant storage access: `termux-setup-storage`',
      '2. Update packages: `apt update -y && apt upgrade -y`',
      '3. Install the listed tools: `pkg install -y bash wget mpv`',
      '4. Download the setup script for review: `wget -O gata.sh ' + INSTALL_SCRIPT + '`',
      '5. Inspect `gata.sh` before deciding whether to run it. Only execute code you trust.',
      '   To review it in Termux: `less gata.sh`; manual execution, if trusted: `bash gata.sh`.',
      '',
      'HEROKU DEPLOYMENT',
      `Original GataBot-MD template: ${HEROKU_TEMPLATE}`,
      'This link deploys the original GataBot-MD repository; it is not configured for REDDRAGON.',
      'Buildpacks listed by the source:',
      'https://github.com/jonathanong/heroku-buildpack-ffmpeg-latest.git',
      'https://github.com/clhuang/heroku-buildpack-webp-binaries.git'
    ];

    await socket.sendMessage(from, {
      text: redDragon('GATABOT-MD INSTALLATION GUIDE', lines, footer)
    }, { quoted: msg });
  }
};
