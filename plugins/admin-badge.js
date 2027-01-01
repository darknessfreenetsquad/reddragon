'use strict';

/*
 * plugins/admin-badge.js
 * Experimental WhatsApp member-label admin badge.
 * Branding: ʀᴇᴅᴅʀᴀɢᴏɴ
 *
 * Usage:
 *   .adminbadge on
 *   .adminbadge off
 *
 * This uses an undocumented WhatsApp protocol message. WhatsApp may ignore
 * the update, and support can vary between Baileys / WhatsApp versions.
 */

const { proto } = require('@whiskeysockets/baileys');
const { redDragon } = require('../lib/response-style');

const BRAND_LABEL = 'ʀᴇᴅᴅʀᴀɢᴏɴ';

module.exports = {
  commands: ['adminbadge'],
  async run(ctx) {
    const { socket, from, msg, args = [], isOwner, footer } = ctx;

    if (!isOwner) {
      await socket.sendMessage(from, {
        text: redDragon('ADMIN BADGE', ['Only the bot owner can change this account-level badge.'], footer)
      }, { quoted: msg });
      return;
    }

    const requested = String(args[0] || 'on').trim().toLowerCase();
    if (!['on', 'off'].includes(requested)) {
      await socket.sendMessage(from, {
        text: redDragon('ADMIN BADGE', ['Usage: .adminbadge on', '       .adminbadge off'], footer)
      }, { quoted: msg });
      return;
    }

    if (typeof socket.relayMessage !== 'function' ||
        !proto?.MemberLabel ||
        typeof proto.MemberLabel.encode !== 'function') {
      await socket.sendMessage(from, {
        text: redDragon('ADMIN BADGE', ['This Baileys build does not expose the required MemberLabel protocol support.'], footer)
      }, { quoted: msg });
      return;
    }

    const enabled = requested === 'on';
    const originalEncode = proto.MemberLabel.encode;
    let patched = false;

    try {
      // Older protobuf schemas may omit showAdminBadge. Add field 3 (wire tag
      // 24) only for this encode call, then restore the original encoder.
      if (!originalEncode.toString().includes('showAdminBadge')) {
        proto.MemberLabel.encode = function encodeWithAdminBadge(message, writer) {
          const output = originalEncode.call(this, message, writer);
          if (message?.showAdminBadge === true) output.uint32(24).bool(true);
          return output;
        };
        patched = true;
      }

      await socket.relayMessage(from, {
        protocolMessage: {
          type: 30,
          memberLabel: {
            label: BRAND_LABEL,
            labelTimestamp: Math.floor(Date.now() / 1000),
            showAdminBadge: enabled
          }
        }
      }, {
        additionalNodes: [{
          tag: 'meta',
          attrs: { tag_reason: 'user_update', appdata: 'member_tag' },
          content: undefined
        }]
      });

      await socket.sendMessage(from, {
        text: redDragon('ADMIN BADGE', [
          enabled
            ? 'ʀᴇᴅᴅʀᴀɢᴏɴ admin badge update sent.'
            : 'ʀᴇᴅᴅʀᴀɢᴏɴ admin badge removal update sent.',
          'WhatsApp must accept the experimental member-label update for it to appear.'
        ], footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('[REDDRAGON ADMIN BADGE] Update failed:', error);
      await socket.sendMessage(from, {
        text: redDragon('ADMIN BADGE', [
          'Update failed: ' + String(error?.message || error).slice(0, 140)
        ], footer)
      }, { quoted: msg });
    } finally {
      if (patched) proto.MemberLabel.encode = originalEncode;
    }
  }
};
