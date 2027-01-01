'use strict';
/*
 * RedDragon shared WhatsApp group chat themes.
 * .theme <preset> | .theme all <preset> | .theme reset
 * .bubblecolor #RRGGBB | .bubblecolor all #RRGGBB
 * .wallpaper reset | .themecheck
 *
 * WhatsApp controls whether each participant's client renders the shared
 * group-theme update. This plugin cannot force unsupported clients to show it.
 */
const fs = require('fs');
const path = require('path');
const { redDragon } = require('../lib/theme');

const PRESETS = {
  blue: 'Default-Blue@Minimal',
  'blue-tonal': 'Default-Blue@Tonal@Minimal',
  emerald: 'Emerald@Minimal',
  'emerald-tonal': 'Emerald@Tonal@Minimal',
  pink: 'Pink@Minimal',
  red: 'Red@Minimal',
  'royal-blue': 'Royal-Blue@Minimal',
  purple: 'Tyrian-Purple@Minimal',
  green: 'WhatsApp-Green@Minimal'
};
const TYPE = 34;
const FIELD_30_TAG = 242;
let patch = { source: false, proto: false, error: '' };

function patchSendLayer() {
  try {
    let entry = require.resolve('@whiskeysockets/baileys');
    let dir = path.dirname(entry);
    let file = null;
    for (let i = 0; i < 6 && !file; i++) {
      const candidates = [
        path.join(dir, 'lib', 'Socket', 'messages-send.js'),
        path.join(dir, 'Socket', 'messages-send.js')
      ];
      file = candidates.find(fs.existsSync) || null;
      dir = path.dirname(dir);
    }
    if (!file) throw new Error('Baileys messages-send.js was not found');
    let source = fs.readFileSync(file, 'utf8');
    if (source.includes('isRedDragonChatTheme')) {
      patch.source = true;
      return;
    }
    const pattern = /const\s+mediaType\s*=\s*originalMediaType\s*\|\|\s*getMediaType\(message\)\s*;?/;
    if (!pattern.test(source)) throw new Error('Expected mediaType assignment was not found');
    source = source.replace(pattern,
      'const isRedDragonChatTheme = message.protocolMessage?.type === 34;\n      const mediaType = originalMediaType || (isRedDragonChatTheme ? "chat_theme" : getMediaType(message));');
    fs.writeFileSync(file, source, 'utf8');
    patch.source = true;
  } catch (e) {
    patch.error = e.message;
    console.warn('[RedDragon theme] Send-layer patch failed:', e.message);
  }
}
// plugin-loader loads this file before pair.js imports Baileys.
patchSendLayer();

function varint(value) {
  let n = BigInt(value);
  const out = [];
  while (n > 127n) { out.push(Number((n & 127n) | 128n)); n >>= 7n; }
  out.push(Number(n));
  return Buffer.from(out);
}
function bytesField(field, data) {
  return Buffer.concat([varint((field << 3) | 2), varint(data.length), data]);
}
function varintField(field, value) {
  return Buffer.concat([varint(field << 3), varint(value)]);
}
function fixed32Field(field, value) {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(Number(value) >>> 0, 0);
  return Buffer.concat([varint((field << 3) | 5), b]);
}
function encodeSetting(s) {
  const out = [];
  if (s.settingTimestampMs != null) out.push(varintField(1, s.settingTimestampMs));
  if (s.clearTheme != null) out.push(varintField(2, s.clearTheme ? 1 : 0));
  if (s.colorSchemeId) out.push(bytesField(3, Buffer.from(String(s.colorSchemeId))));
  if (s.solidColor) {
    const c = s.solidColor;
    const nested = [];
    if (c.backgroundLightArgb != null) nested.push(fixed32Field(1, c.backgroundLightArgb));
    if (c.backgroundDarkArgb != null) nested.push(fixed32Field(2, c.backgroundDarkArgb));
    if (c.isDoodleEnabled != null) nested.push(varintField(3, c.isDoodleEnabled ? 1 : 0));
    out.push(bytesField(11, Buffer.concat(nested)));
  }
  return Buffer.concat(out);
}
function patchProto() {
  try {
    const { proto } = require('@whiskeysockets/baileys');
    const P = proto && proto.Message && proto.Message.ProtocolMessage;
    if (!P || !P.encode || !P.fromObject) throw new Error('ProtocolMessage protobuf helpers unavailable');
    if (P.__redDragonThemePatched) { patch.proto = true; return; }
    const fromObject = P.fromObject;
    P.fromObject = function (obj) {
      const result = fromObject.call(this, obj);
      if (obj && obj.chatThemeSetting) result.chatThemeSetting = Object.assign({}, obj.chatThemeSetting);
      return result;
    };
    const encode = P.encode;
    P.encode = function (message, writer) {
      const output = encode.call(this, message, writer);
      if (message && message.chatThemeSetting) output.uint32(FIELD_30_TAG).bytes(encodeSetting(message.chatThemeSetting));
      return output;
    };
    Object.defineProperty(P, '__redDragonThemePatched', { value: true });
    patch.proto = true;
  } catch (e) {
    patch.error = [patch.error, e.message].filter(Boolean).join('; ');
    console.warn('[RedDragon theme] Protobuf patch failed:', e.message);
  }
}
patchProto();

function parseColor(input) {
  const s = String(input || '').trim().replace(/^#/, '');
  if (!/^(?:[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)) return null;
  return Number.parseInt(s.length === 6 ? 'FF' + s : s, 16) >>> 0;
}
function isBotAdmin(metadata, socket) {
  const bot = String(socket.user && socket.user.id || '').split('@')[0].split(':')[0].replace(/\D/g, '');
  return (metadata && metadata.participants || []).some(p => {
    const ids = [p.id, p.jid, p.phoneNumber].filter(Boolean);
    return ids.some(id => id === socket.user.id ||
      String(id).split('@')[0].split(':')[0].replace(/\D/g, '') === bot) &&
      ['admin', 'superadmin'].includes(p.admin);
  });
}
async function targets(ctx, all) {
  if (!all) {
    if (!ctx.isGroup) throw new Error('Run this in a group, or use .theme all <preset>.');
    if (!ctx.isBotAdmin) throw new Error('RedDragon must be a group admin first.');
    return [ctx.from];
  }
  if (typeof ctx.socket.groupFetchAllParticipating !== 'function') {
    throw new Error('This Baileys build cannot list joined groups.');
  }
  const groups = await ctx.socket.groupFetchAllParticipating();
  const result = [];
  for (const jid of Object.keys(groups || {}).filter(x => x.endsWith('@g.us'))) {
    try {
      const metadata = groups[jid] && groups[jid].participants ? groups[jid] : await ctx.socket.groupMetadata(jid);
      if (isBotAdmin(metadata, ctx.socket)) result.push(jid);
    } catch (e) { console.warn('[RedDragon theme] Group check failed:', jid, e.message); }
  }
  return result;
}
async function sendTheme(socket, jid, setting) {
  if (!patch.source || !patch.proto) {
    throw new Error('This installed Baileys build could not be patched for group themes. ' + patch.error);
  }
  await socket.relayMessage(jid, {
    protocolMessage: { type: TYPE, chatThemeSetting: Object.assign({ settingTimestampMs: Date.now() }, setting) }
  }, { additionalAttributes: { type: 'media' } });
}
async function apply(ctx, list, setting) {
  let sent = 0;
  const errors = [];
  for (const jid of list) {
    try {
      await sendTheme(ctx.socket, jid, setting);
      sent++;
      await new Promise(resolve => setTimeout(resolve, 350));
    } catch (e) { errors.push(e.message); }
  }
  return { sent, errors };
}
async function reply(ctx, title, lines) {
  await ctx.socket.sendMessage(ctx.from, { text: redDragon(title, lines, ctx.footer) }, { quoted: ctx.msg });
}
module.exports = {
  commands: ['theme', 'bubblecolor', 'wallpaper', 'themecheck'],
  async run(ctx) {
    const { command, args = [] } = ctx;
    if (!ctx.isOwner) {
      await reply(ctx, 'GROUP CHAT THEME', ['Only the RedDragon owner can change group themes.']);
      return;
    }
    try {
      const cfg = (await ctx.getUserConfig()) || {};
      const all = String(args[0] || '').toLowerCase() === 'all';
      const value = String(args[all ? 1 : 0] || '').trim();
      if (command === 'themecheck') {
        const saved = cfg.RED_DRAGON_CHAT_THEME;
        await reply(ctx, 'CHAT THEME STATUS', [
          'Last requested: ' + (saved && saved.label || 'Not set by RedDragon'),
          'Send-layer patch: ' + (patch.source ? 'ready' : 'failed'),
          'Protobuf patch: ' + (patch.proto ? 'ready' : 'failed'),
          'This is not a live confirmation from every participant device.'
        ]);
        return;
      }
      if (command === 'wallpaper') {
        if (value.toLowerCase() !== 'reset') {
          await reply(ctx, 'GROUP WALLPAPER', [
            'Custom image wallpaper upload is not enabled for the installed Baileys fork yet.',
            'Use .wallpaper reset or .theme <preset>.'
          ]);
          return;
        }
        const list = await targets(ctx, all);
        const result = await apply(ctx, list, { clearTheme: true });
        cfg.RED_DRAGON_CHAT_THEME = { label: 'Default (reset)', updatedAt: Date.now() };
        await ctx.setUserConfig(cfg);
        await reply(ctx, 'WALLPAPER RESET', [
          'Reset sent to ' + result.sent + '/' + list.length + ' eligible groups.',
          result.errors.length ? 'Send failures: ' + result.errors.length : 'No send errors reported.',
          'Compatible WhatsApp clients may display the reset.'
        ]);
        return;
      }
      if (command === 'theme') {
        if (!value) {
          await reply(ctx, 'GROUP CHAT THEME', [
            'Usage: .theme <preset>',
            'All bot-admin groups: .theme all <preset>',
            'Presets: ' + Object.keys(PRESETS).join(', '),
            'Reset: .theme reset'
          ]);
          return;
        }
        const preset = PRESETS[value.toLowerCase()];
        if (value.toLowerCase() !== 'reset' && !preset) {
          await reply(ctx, 'GROUP CHAT THEME', ['Unknown preset: ' + value, 'Available: ' + Object.keys(PRESETS).join(', ')]);
          return;
        }
        const list = await targets(ctx, all);
        const setting = value.toLowerCase() === 'reset' ? { clearTheme: true } : { colorSchemeId: preset };
        const result = await apply(ctx, list, setting);
        cfg.RED_DRAGON_CHAT_THEME = {
          label: value.toLowerCase() === 'reset' ? 'Default (reset)' : value,
          value: preset || null,
          updatedAt: Date.now()
        };
        await ctx.setUserConfig(cfg);
        await reply(ctx, 'GROUP CHAT THEME', [
          'Update sent to ' + result.sent + '/' + list.length + ' eligible groups.',
          'Selection: ' + cfg.RED_DRAGON_CHAT_THEME.label,
          result.errors.length ? 'Send failures: ' + result.errors.length : 'No send errors reported.',
          'Compatible WhatsApp clients may show the shared group theme.'
        ]);
        return;
      }
      if (command === 'bubblecolor') {
        const colorArg = all ? String(args[1] || '') : value;
        const color = parseColor(colorArg);
        if (color == null) {
          await reply(ctx, 'GROUP BUBBLE COLOR', [
            'Usage: .bubblecolor #RRGGBB',
            'All bot-admin groups: .bubblecolor all #RRGGBB',
            'Example: .bubblecolor #E60026'
          ]);
          return;
        }
        const list = await targets(ctx, all);
        const result = await apply(ctx, list, {
          solidColor: { backgroundLightArgb: color, backgroundDarkArgb: color, isDoodleEnabled: false }
        });
        cfg.RED_DRAGON_CHAT_THEME = { label: 'Custom color ' + colorArg, value: colorArg, updatedAt: Date.now() };
        await ctx.setUserConfig(cfg);
        await reply(ctx, 'GROUP BUBBLE COLOR', [
          'Color update sent to ' + result.sent + '/' + list.length + ' eligible groups.',
          'Color: ' + colorArg,
          result.errors.length ? 'Send failures: ' + result.errors.length : 'No send errors reported.',
          'Client support can vary.'
        ]);
      }
    } catch (e) {
      console.error('[RedDragon theme] Command failed:', e);
      await reply(ctx, 'CHAT THEME ERROR', [String(e.message || e).slice(0, 220)]);
    }
  }
};
