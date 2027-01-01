'use strict';

const { generateWAMessageFromContent, proto } = require('@whiskeysockets/baileys');
const { redDragon } = require('../lib/response-style');

const VERIFY_DELAY_MS = 1500;
const FETCH_LIMIT = 5;
const MAX_TEXT_LENGTH = 4000;

function collectNewsletterMessages(node, output = [], seen = new Set()) {
  if (!node || typeof node !== 'object' || seen.has(node)) return output;
  seen.add(node);

  if (Array.isArray(node)) {
    for (const item of node) collectNewsletterMessages(item, output, seen);
    return output;
  }

  if (node.tag === 'message' && Array.isArray(node.content)) output.push(node);
  if (Array.isArray(node.content)) collectNewsletterMessages(node.content, output, seen);
  return output;
}

function decodePlaintext(plain) {
  if (!plain || plain.content == null) return null;
  try {
    const bytes = Buffer.isBuffer(plain.content)
      ? plain.content
      : Buffer.from(plain.content);
    return proto.Message.decode(bytes);
  } catch (_) {
    return null;
  }
}

function getMessageText(message) {
  return message?.extendedTextMessage?.text || message?.conversation || '';
}

function verifySubscriberOnlyPost(response, expectedText) {
  for (const item of collectNewsletterMessages(response)) {
    const plaintext = item.content.find(part => part?.tag === 'plaintext');
    const decoded = decodePlaintext(plaintext);
    const text = getMessageText(decoded);
    if (text !== expectedText) continue;

    const metadata = item.content
      .filter(part => part?.tag === 'meta')
      .map(part => part.attrs || {});
    const subscriberFlag = metadata.some(attrs => String(attrs.is_wamo_sub).toLowerCase() === 'true');

    return {
      found: true,
      subscriberFlag,
      attrs: item.attrs || {}
    };
  }

  return { found: false, subscriberFlag: false, attrs: {} };
}

function parseTarget(from, args) {
  const first = String(args[0] || '').trim();
  if (first.endsWith('@newsletter')) {
    return { channel: first, text: args.slice(1).join(' ').trim() };
  }
  if (String(from || '').endsWith('@newsletter')) {
    return { channel: from, text: args.join(' ').trim() };
  }
  return { channel: '', text: args.join(' ').trim() };
}

module.exports = {
  commands: ['subonly', 'subscriberspost'],
  async run(ctx) {
    const { socket, from, msg, args = [], footer } = ctx;

    if (!ctx.isOwner) {
      await socket.sendMessage(from, {
        text: redDragon('SUBSCRIBER-ONLY CHANNEL POST', ['Only the bot owner can publish subscriber-only channel posts.'], footer)
      }, { quoted: msg });
      return;
    }

    const { channel, text } = parseTarget(from, args);
    if (!channel || !/^\d{5,30}@newsletter$/.test(channel) || !text) {
      await socket.sendMessage(from, {
        text: redDragon('SUBSCRIBER-ONLY CHANNEL POST', [
          'Usage: .subonly <channel-jid> <message>',
          'Inside a channel: .subonly <message>',
          'Example: .subonly 120363410649913039@newsletter Hello subscribers!'
        ], footer)
      }, { quoted: msg });
      return;
    }

    if (text.length > MAX_TEXT_LENGTH) {
      await socket.sendMessage(from, {
        text: redDragon('SUBSCRIBER-ONLY CHANNEL POST', [
          `Keep the post under ${MAX_TEXT_LENGTH} characters.`
        ], footer)
      }, { quoted: msg });
      return;
    }

    if (typeof socket.sendNode !== 'function') {
      await socket.sendMessage(from, {
        text: redDragon('SUBSCRIBER-ONLY CHANNEL POST', ['This Baileys socket does not expose sendNode. No post was sent.'], footer)
      }, { quoted: msg });
      return;
    }

    if (typeof socket.newsletterFetchMessages !== 'function') {
      await socket.sendMessage(from, {
        text: redDragon('SUBSCRIBER-ONLY CHANNEL POST', ['This Baileys socket does not expose newsletterFetchMessages. No post was sent because delivery could not be verified.'], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const generated = generateWAMessageFromContent(
        channel,
        { extendedTextMessage: { text } },
        { userJid: socket.user?.id }
      );

      if (!generated?.key?.id || !generated.message) {
        throw new Error('Baileys did not generate a valid newsletter message.');
      }

      await socket.sendNode({
        tag: 'message',
        attrs: {
          to: channel,
          id: generated.key.id,
          type: 'text'
        },
        content: [
          { tag: 'meta', attrs: { is_wamo_sub: 'true' } },
          { tag: 'plaintext', attrs: {}, content: proto.Message.encode(generated.message).finish() }
        ]
      });

      await new Promise(resolve => setTimeout(resolve, VERIFY_DELAY_MS));
      const fetched = await socket.newsletterFetchMessages(channel, FETCH_LIMIT);
      const verification = verifySubscriberOnlyPost(fetched, text);

      const lines = [
        `Channel: ${channel}`,
        `Message ID: ${generated.key.id}`,
        verification.found
          ? (verification.subscriberFlag
            ? 'Fetch check: post found with is_wamo_sub=true metadata.'
            : 'Fetch check: post found, but subscriber-only metadata was not present in the fetched node.')
          : 'Fetch check: post was not found in the latest fetched messages.',
        'WhatsApp client-side subscriber access behavior is not independently confirmed by this check.'
      ];

      await socket.sendMessage(from, {
        text: redDragon('SUBSCRIBER-ONLY CHANNEL POST', lines, footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[SUBONLY] Channel post failed:', error);
      await socket.sendMessage(from, {
        text: redDragon('SUBSCRIBER-ONLY CHANNEL POST ERROR', [
          String(error?.message || error).replace(/[\r\n]+/g, ' ').slice(0, 260),
          'Check that the channel is accessible and this Baileys build supports the newsletter node.'
        ], footer)
      }, { quoted: msg });
    }
  },
  verifySubscriberOnlyPost,
  collectNewsletterMessages
};
