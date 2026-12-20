'use strict';

const { redDragon } = require('../lib/response-style');

const GROUP_LINK = /(?:https?:\/\/)?(?:chat\.)?whatsapp\.com\/(?:invite\/)?([0-9A-Za-z]{20,24})/i;
const CHANNEL_LINK = /(?:https?:\/\/)?(?:www\.)?whatsapp\.com\/channel\/([0-9A-Za-z]{22,24})/i;

function formatDate(value) {
  if (!value) return 'Not available';
  const date = new Date(Number(value) > 1e12 ? Number(value) : Number(value) * 1000);
  return Number.isNaN(date.getTime()) ? 'Not available' : date.toLocaleString();
}

module.exports = {
  commands: ['inspect','superinspect'],
  async run(ctx) {
    const { socket, from, msg, args = [], footer } = ctx;
    const text = args.join(' ');
    const groupCode = String(text).match(GROUP_LINK)?.[1];
    const channelCode = String(text).match(CHANNEL_LINK)?.[1];
    if (!groupCode && !channelCode) {
      await socket.sendMessage(from, { text: redDragon('WHATSAPP INSPECTOR', [
        'Send a WhatsApp group invite or channel link.',
        'Example: .inspect https://chat.whatsapp.com/INVITECODE',
        'Example: .inspect https://whatsapp.com/channel/CHANNELCODE'
      ], footer) }, { quoted: msg });
      return;
    }
    try {
      if (groupCode) {
        const info = await socket.groupGetInviteInfo(groupCode);
        const lines = [
          'Name: ' + (info.subject || 'Not available'),
          'Group ID: ' + (info.id || 'Not available'),
          'Created: ' + formatDate(info.creation),
          'Owner: ' + (info.owner || 'Not available'),
          'Members: ' + (info.size ?? 'Not available'),
          'Description: ' + (info.desc || 'Not available'),
          'Community: ' + (info.isCommunity ? 'Yes' : 'No'),
          'Announcements: ' + (info.announce ? 'Enabled' : 'Disabled'),
          'Join approval: ' + (info.joinApprovalMode ? 'Enabled' : 'Disabled')
        ];
        await socket.sendMessage(from, { text: redDragon('GROUP LINK INSPECTOR', lines, footer) }, { quoted: msg });
        return;
      }
      const info = await socket.newsletterMetadata('invite', channelCode);
      if (!info) throw new Error('Channel was not found or its information is unavailable.');
      const lines = [
        'Name: ' + (info.name || 'Not available'),
        'Channel ID: ' + (info.id || 'Not available'),
        'Description: ' + (info.description || 'Not available'),
        'Subscribers: ' + (info.subscribers ?? 'Not available'),
        'State: ' + (info.state || 'Not available'),
        'Verification: ' + (info.verification || 'Not available'),
        'Created: ' + formatDate(info.creation_time)
      ];
      await socket.sendMessage(from, { text: redDragon('CHANNEL LINK INSPECTOR', lines, footer) }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('INSPECT ERROR', [error.message || 'WhatsApp could not inspect this link. The link may be invalid or the feature may not be supported by this connection.'], footer) }, { quoted: msg });
    }
  }
};
