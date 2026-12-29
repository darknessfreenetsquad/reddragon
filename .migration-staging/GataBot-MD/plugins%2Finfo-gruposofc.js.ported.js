'use strict';

const config = require('../config');
const { redDragon } = require('../lib/response-style');

const SOURCE_COMMUNITY_INVITE = 'https://chat.whatsapp.com/JqcMEpuH7OW9gZNWbtZMnx';

function usableHttpsUrl(value) {
  const candidate = String(value || '').trim();
  if (!candidate) return '';

  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

module.exports = {
  // `linkgc` is already owned by the target's group-invite command; use a numbered alias here.
  commands: [
    'linkgc2',
    'grupos',
    'gruposgatabot',
    'gatabotgrupos',
    'gruposdegatabot',
    'groupofc',
    'gruposgb',
    'grupogb',
    'groupgb'
  ],

  async run(ctx) {
    const { socket, from, msg, footer } = ctx;
    const settings = ctx.config || config;
    const lines = [
      'Welcome to the GataBot community.',
      'The invite below was published by the source project; verify that it is still active before sharing.',
      `Community group invite: ${SOURCE_COMMUNITY_INVITE}`
    ];
    const channelLink = usableHttpsUrl(settings.CHANNEL_LINK);
    const groupInviteLink = usableHttpsUrl(settings.GROUP_INVITE_LINK);

    if (channelLink) lines.push(`Configured channel link: ${channelLink}`);
    if (groupInviteLink && groupInviteLink !== channelLink) {
      lines.push(`Configured group invite: ${groupInviteLink}`);
    }
    lines.push('', 'Please do not join with bot accounts, and be respectful.');

    await socket.sendMessage(from, {
      text: redDragon('GATABOT COMMUNITY LINKS', lines, footer)
    }, { quoted: msg });
  }
};
