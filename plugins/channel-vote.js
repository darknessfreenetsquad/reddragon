'use strict';

/*
 * RedDragon Channel Poll Vote
 * Usage: .channelvote <channel-jid> <poll-server-id> <exact-option-text>
 * Example: .channelvote 120363410649913039@newsletter 106 Hey
 *
 * This uses WhatsApp's experimental newsletter poll-vote stanza. A successful
 * sendNode call only confirms submission to the socket, not that WhatsApp
 * accepted or displayed the vote. The option text must match the poll exactly.
 */

const { createHash, randomBytes } = require('node:crypto');
const { redDragon } = require('../lib/response-style');

const CHANNEL_JID = /^\d{5,30}@newsletter$/;
const SERVER_ID = /^\d{1,20}$/;

module.exports = {
  commands: ['channelvote', 'chvote'],
  async run(ctx) {
    const { socket, from, msg, args = [], footer } = ctx;
    const reply = text => socket.sendMessage(from, {
      text: redDragon('CHANNEL POLL VOTE', text, footer)
    }, { quoted: msg });

    if (!ctx.isOwner) {
      return reply(['Only the bot owner can submit a channel poll vote.']);
    }

    const input = args.join(' ').trim();
    const first = input.match(/^(\S+)\s+(\S+)\s+([\s\S]+)$/);
    if (!first) {
      return reply([
        'Vote in a WhatsApp Channel poll using the exact option text.',
        'Usage: .channelvote <channel-jid> <poll-server-id> <option>',
        'Example: .channelvote 120363410649913039@newsletter 106 Hey',
        'Alias: .chvote'
      ]);
    }

    const [, jid, serverId, option] = first;
    if (!CHANNEL_JID.test(jid)) return reply(['Invalid channel JID. It must end with @newsletter.']);
    if (!SERVER_ID.test(serverId)) return reply(['Invalid poll server ID. Use the numeric ID shown for the poll.']);
    if (option.length > 200) return reply(['Poll option text is too long. Maximum: 200 characters.']);
    if (typeof socket.sendNode !== 'function') {
      return reply(['This WhatsApp session does not expose sendNode, so the experimental vote stanza is unavailable.']);
    }

    try {
      const optionHash = createHash('sha256').update(option, 'utf8').digest();
      const voteId = '3EB0' + randomBytes(9).toString('hex').toUpperCase();

      await socket.sendNode({
        tag: 'message',
        attrs: {
          to: jid,
          id: voteId,
          server_id: serverId,
          type: 'poll'
        },
        content: [
          { tag: 'meta', attrs: { polltype: 'vote' } },
          {
            tag: 'votes',
            attrs: {},
            content: [{ tag: 'vote', attrs: {}, content: optionHash }]
          }
        ]
      });

      return reply([
        'Vote stanza submitted to WhatsApp.',
        'Channel: ' + jid,
        'Poll ID: ' + serverId,
        'Option: ' + option,
        'Vote ID: ' + voteId,
        'WhatsApp acceptance and the updated poll count are not verified by this command.'
      ]);
    } catch (error) {
      console.error('[REDDRAGON CHANNEL VOTE]', error);
      return reply([
        'Could not submit the channel poll vote.',
        String(error?.message || error).slice(0, 220)
      ]);
    }
  }
};
