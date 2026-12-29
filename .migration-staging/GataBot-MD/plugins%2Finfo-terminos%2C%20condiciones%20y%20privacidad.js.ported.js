'use strict';

const { redDragon } = require('../../lib/response-style');

const TERMS_NOTICE = [
  'SOURCE-PROJECT NOTICE: This is an English adaptation of the GataBot-MD notice, not a verified privacy policy or terms document for RedDragon. Review and replace these statements before presenting them as RedDragon policy.',
  '',
  'PRIVACY TERMS',
  '• The original notice says that media, links, locations, audio, stickers, GIFs, and contacts shared with official bot accounts are not shared with others or used outside the bot.',
  '• It says that chats on official numbers are deleted every 24 hours according to WhatsApp temporary-message settings. Availability is not guaranteed around the clock.',
  '• The notice says GataBot does not reveal anonymous-chat users’ details; however, people using anonymous chat may disclose their own details.',
  '• Data associated with official user accounts, groups, and settings may be reset, modified, or corrected to keep the bot operating. The source notice says users may request compensation through Instagram or its report command and must provide evidence.',
  '• The source disclaims responsibility for unofficial copies, unrelated repositories, and third-party integrations that may put users at risk. Its sub-bot assurance applies only to official accounts.',
  '',
  'TERMS OF USE',
  '• Using the bot means accepting the terms that apply to its features.',
  '• The source notice warns that some material may be intended only for adults aged 18 or older.',
  '• It describes the bot’s images, videos, and audio as public-use material, but asks users not to disrespectfully edit existing material carrying the bot’s name or relevant information.',
  '• When requesting that an official account join a group, avoid groups promoting hate, viruses, inappropriate content, discrimination, or unsupported campaigns.',
  '• Treat official announcements respectfully. An unsolicited message may come from a real person rather than an automated command.',
  '• Users are responsible for how they use the sub-bot feature; the source notice disclaims responsibility for that use.',
  '',
  'CONDITIONS OF USE',
  '• Do not call or video-call official bot numbers; this can disrupt bot operation.',
  '• Do not use official bot accounts for hostile activity or send repeated spam or messages that may disrupt the service.',
  '• Commands used to harass or seriously disturb other users may result in warnings or sanctions.',
  '',
  'SOURCE LINKS',
  'Official repository: https://github.com/GataNina-Li/GataBot-MD',
  'Support account listed in the source notice: https://www.instagram.com/gata_dios',
  'Creator donation link listed in the source notice: https://paypal.me/OficialGD'
];

module.exports = {
  commands: ['terms', 'term', 'termsandconditions', 'termsofuse', 'privacy', 'privacypolicy', 'termsprivacy'],
  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    await socket.sendMessage(from, {
      text: redDragon('TERMS, CONDITIONS & PRIVACY', TERMS_NOTICE, footer)
    }, { quoted: msg });
  }
};
