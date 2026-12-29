'use strict';

const GROUP_WELCOME_SETTINGS_KEY = 'GROUP_WELCOME_SETTINGS';
const DEFAULT_WELCOME_MESSAGE = 'We are glad you joined. Please read the group description and enjoy your stay.';
const DEFAULT_FOOTER = '© ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs';

function isGroupWelcomeEnabled(config, groupJid) {
  const settings = config?.[GROUP_WELCOME_SETTINGS_KEY];
  if (!settings || !Object.prototype.hasOwnProperty.call(settings, groupJid)) return true;
  const value = settings[groupJid];
  return value === true || ['on', 'true'].includes(String(value).toLowerCase());
}

function setGroupWelcomeEnabled(config, groupJid, enabled) {
  return {
    ...(config || {}),
    [GROUP_WELCOME_SETTINGS_KEY]: {
      ...((config && config[GROUP_WELCOME_SETTINGS_KEY]) || {}),
      [groupJid]: Boolean(enabled)
    }
  };
}

function participantJid(value) {
  if (typeof value === 'string') return value;
  return value?.id || value?.jid || null;
}

function buildWelcomeCaption({ participants = [], groupName = 'our group', message, footer = DEFAULT_FOOTER } = {}) {
  const mentions = [...new Set(participants.map(participantJid).filter(jid => typeof jid === 'string' && jid.includes('@')))];
  const names = mentions.map(jid => '@' + jid.split('@')[0].split(':')[0]);
  const cleanGroupName = String(groupName || 'our group').replace(/[\r\n]+/g, ' ').trim().slice(0, 72) || 'our group';
  const customMessage = String(message || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 180);
  const greeting = names.length === 1 ? `👋 Welcome, ${names[0]}!` : `👋 Welcome, ${names.join(' ')}!`;
  const text = [
    '╭━━━〔 🐉 REDDRAGON 〕━━━╮',
    '          ✨ WELCOME ✨',
    '',
    greeting,
    `🏠 You are now part of *${cleanGroupName}*.`,
    '',
    customMessage || DEFAULT_WELCOME_MESSAGE,
    'Let’s keep the group friendly and welcoming.',
    '',
    '╰━━━━━━━━━━━━━━━━━━━━━━╯',
    '',
    footer
  ].join('\n');
  return { text, mentions };
}

module.exports = {
  GROUP_WELCOME_SETTINGS_KEY,
  DEFAULT_WELCOME_MESSAGE,
  isGroupWelcomeEnabled,
  setGroupWelcomeEnabled,
  buildWelcomeCaption
};
