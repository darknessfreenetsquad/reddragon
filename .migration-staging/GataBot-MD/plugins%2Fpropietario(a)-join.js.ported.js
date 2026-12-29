'use strict';

const { redDragon } = require('../../lib/response-style');

const INVITE_LINK = /(?:https?:\/\/)?chat\.whatsapp\.com\/([0-9A-Za-z]{20,24})/i;

function getMessageText(message) {
  if (!message) return '';
  if (typeof message.conversation === 'string') return message.conversation;
  return message.extendedTextMessage?.text
    || message.imageMessage?.caption
    || message.videoMessage?.caption
    || message.documentMessage?.caption
    || '';
}

function response(title, lines, footer) {
  return redDragon(title, lines, footer);
}

module.exports = {
  commands: ['unete', 'join', 'nuevogrupo', 'unir', 'unite', 'unirse', 'entra', 'entrar'],

  async run(ctx) {
    const {
      socket,
      from,
      msg,
      args = [],
      prefix = '.',
      footer = '',
      isOwner
    } = ctx || {};

    const sendReply = async (text) => socket.sendMessage(
      from,
      { text },
      msg ? { quoted: msg } : undefined
    );

    if (!socket || !from) return;

    // Joining an external group is restricted to the configured bot owner.
    if (isOwner !== true) {
      return sendReply(response(
        'OWNER ONLY',
        ['Only the configured bot owner may ask the bot to join a group.'],
        footer
      ));
    }

    const quotedMessage = msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    const quotedText = getMessageText(quotedMessage);
    const suppliedText = [quotedText, Array.isArray(args) ? args.join(' ') : String(args || '')]
      .filter(Boolean)
      .join('\n');
    const match = suppliedText.match(INVITE_LINK);
    const code = match?.[1];

    if (!code) {
      return sendReply(response(
        'GROUP INVITE LINK REQUIRED',
        [`Usage: ${prefix}join <chat.whatsapp.com invite link>`, 'You may also reply to a message containing the invite link.'],
        footer
      ));
    }

    let groupId;
    try {
      groupId = await socket.groupAcceptInvite(code);
    } catch (error) {
      console.error('Could not join the requested group:', error?.message || error);
      return sendReply(response(
        'COULD NOT JOIN GROUP',
        ['The invite may be invalid, expired, or unavailable to the bot. Check the link and try again.'],
        footer
      ));
    }

    if (typeof groupId !== 'string' || !groupId) {
      return sendReply(response(
        'JOIN RESULT UNAVAILABLE',
        ['The messaging library did not return a group ID, so no welcome message was sent.'],
        footer
      ));
    }

    try {
      await socket.sendMessage(groupId, {
        text: response('RED DRAGON JOINED', ['The bot joined this group by owner request.'], footer)
      });
    } catch (error) {
      // The join succeeded; report that the optional welcome message could not be sent.
      console.error('Could not send the group welcome message:', error?.message || error);
    }

    return sendReply(response(
      'GROUP JOINED',
      ['The bot successfully joined the invited group.'],
      footer
    ));
  }
};
