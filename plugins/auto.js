'use strict';

const { redDragon } = require('../lib/response-style');

const DEFAULT_CAPTION = 'BE WISE IT TIME IN EVERYTIME SO GET UP⚠️';
const DEFAULT_REACTIONS = ['❤️', '🔥', '😂', '😍', '👏', '👍', '💯', '🎉', '🥰', '🤩', '🙏', '💚', '💙', '🫡', '⚡', '👑'];
const timers = new WeakMap();

function enabled(value, fallback = false) {
  if (value === undefined || value === null) return fallback;
  return value === true || String(value).toLowerCase() === 'true' || String(value).toLowerCase() === 'on';
}
function smallCaps(value) {
  const map = { a:'ᴀ', b:'ʙ', c:'ᴄ', d:'ᴅ', e:'ᴇ', f:'ꜰ', g:'ɢ', h:'ʜ', i:'ɪ', j:'ᴊ', k:'ᴋ', l:'ʟ', m:'ᴍ', n:'ɴ', o:'ᴏ', p:'ᴘ', q:'ǫ', r:'ʀ', s:'s', t:'ᴛ', u:'ᴜ', v:'ᴠ', w:'ᴡ', x:'x', y:'ʏ', z:'ᴢ' };
  return String(value || '').toLowerCase().replace(/[a-z]/g, letter => map[letter] || letter);
}
function isNewsletter(jid) { return typeof jid === 'string' && jid.endsWith('@newsletter'); }
function isGroup(jid) { return typeof jid === 'string' && jid.endsWith('@g.us'); }

module.exports = {
  commands: ['auto'],
  async run(ctx) {
    const { socket, from, msg, args, footer, isOwner, getUserConfig, setUserConfig } = ctx;
    if (!isOwner) {
      await socket.sendMessage(from, { text: redDragon('AUTO SETTINGS', ['Only the bot owner can change automation settings.'], footer) }, { quoted: msg });
      return;
    }
    const current = { ...((await getUserConfig?.()) || {}) };
    const feature = String(args[0] || '').toLowerCase();
    const value = String(args[1] || '').toLowerCase();
    const onOff = ['on', 'off'].includes(value);
    const setFlag = (key, next) => { current[key] = next; };
    let message = '';

    if (feature === 'typing' && onOff) {
      setFlag('AUTO_TYPING', value === 'on');
      message = 'Auto typing ' + value.toUpperCase() + '.';
    } else if (feature === 'recording' && onOff) {
      setFlag('AUTO_RECORDING', value === 'on');
      message = 'Auto recording presence ' + value.toUpperCase() + '.';
    } else if ((feature === 'reactgroup' || feature === 'groupreact') && onOff) {
      setFlag('AUTO_REACT_GROUP', value === 'on');
      message = 'Automatic group reactions ' + value.toUpperCase() + '.';
    } else if ((feature === 'reactchannel' || feature === 'channelreact') && onOff) {
      setFlag('AUTO_REACT_CHANNEL', value === 'on');
      message = 'Automatic channel reactions ' + value.toUpperCase() + '.';
    } else if (feature === 'react' && onOff) {
      setFlag('AUTO_REACT_GROUP', value === 'on');
      setFlag('AUTO_REACT_CHANNEL', value === 'on');
      message = 'Group and channel reactions ' + value.toUpperCase() + '.';
    } else if (feature === 'vv' && onOff) {
      // Do not silently copy another person's view-once media. Manual .vv remains available.
      setFlag('AUTO_VV_REQUESTED', value === 'on');
      message = value === 'on'
        ? 'Auto VV preference saved. Automatic copying of other people’s view-once media is not enabled; use .vv on a message when its sender has agreed.'
        : 'Auto VV preference OFF. Manual .vv remains available.';
    } else if (feature === 'caption' && String(args[1] || '').toLowerCase() === 'profile') {
      const caption = smallCaps(args.slice(2).join(' ').trim() || DEFAULT_CAPTION);
      if (caption.length > 139) {
        message = 'Profile About text must be 139 characters or fewer.';
      } else if (typeof socket.updateProfileStatus !== 'function') {
        message = 'This Baileys connection does not support profile About updates.';
      } else {
        await socket.updateProfileStatus(caption);
        current.AUTO_PROFILE_CAPTION = caption;
        message = 'WhatsApp profile About updated to:\n' + caption;
      }
    } else if (feature === 'show' || !feature) {
      const profile = current.AUTO_PROFILE_CAPTION || DEFAULT_CAPTION;
      message = [
        'Typing: ' + (enabled(current.AUTO_TYPING) ? 'ON' : 'OFF'),
        'Recording presence: ' + (enabled(current.AUTO_RECORDING) ? 'ON' : 'OFF'),
        'Group reactions: ' + (enabled(current.AUTO_REACT_GROUP, true) ? 'ON' : 'OFF'),
        'Channel reactions: ' + (enabled(current.AUTO_REACT_CHANNEL, true) ? 'ON' : 'OFF'),
        'Auto VV: ' + (enabled(current.AUTO_VV_REQUESTED) ? 'REQUESTED (privacy-limited)' : 'OFF'),
        'Profile caption: ' + profile,
        'Commands: .auto typing on|off, .auto recording on|off',
        '.auto reactgroup on|off, .auto reactchannel on|off',
        '.auto react on|off (controls both)',
        '.auto vv on|off',
        '.auto caption profile <text>'
      ].join('\n');
    } else {
      message = [
        'Usage:',
        '.auto typing on|off',
        '.auto recording on|off',
        '.auto vv on|off',
        '.auto react on|off',
        '.auto reactgroup on|off',
        '.auto reactchannel on|off',
        '.auto caption profile <text>',
        '.auto show'
      ].join('\n');
    }

    if (feature !== 'show' && feature) await setUserConfig?.(current);
    await socket.sendMessage(from, { text: redDragon('RED XMD AUTOMATION', message.split('\n'), footer) }, { quoted: msg });
  },

  async onMessage(socket, msg, userConfig = {}) {
    const jid = msg?.key?.remoteJid;
    if (!jid || !msg.message || jid === 'status@broadcast') return;
    const fromMe = Boolean(msg.key.fromMe);
    const group = isGroup(jid);

    // Auto VV only archives view-once media sent by the bot owner themselves.
    // It deliberately does not copy another person's view-once message.
    if (fromMe && enabled(userConfig.AUTO_VV_REQUESTED)) {
      try {
        const viewOnce = require('./view-once');
        const envelope = viewOnce.unwrap(msg.message);
        if (envelope.isViewOnce) {
          const media = await viewOnce.downloadSource(socket, { key: msg.key, message: msg.message });
          if (media?.buffer?.length) {
            const caption = media.payload?.caption || 'Saved from your own view-once message.';
            let outgoing;
            if (media.kind === 'imageMessage') outgoing = { image: media.buffer, mimetype: media.payload.mimetype || 'image/jpeg', caption };
            else if (media.kind === 'videoMessage') outgoing = { video: media.buffer, mimetype: media.payload.mimetype || 'video/mp4', caption };
            else if (media.kind === 'audioMessage') outgoing = { audio: media.buffer, mimetype: media.payload.mimetype || 'audio/ogg; codecs=opus', ptt: Boolean(media.payload.ptt) };
            else if (media.kind === 'stickerMessage') outgoing = { sticker: media.buffer };
            else outgoing = { document: media.buffer, mimetype: media.payload.mimetype || 'application/octet-stream', fileName: media.payload.fileName || 'saved-view-once', caption };
            await socket.sendMessage(jid, outgoing);
          }
        }
      } catch (error) {
        console.warn('[AUTO VV] Could not archive owner-sent view-once media:', error.message);
      }
    }
    const channel = isNewsletter(jid);

    const reactGroup = enabled(userConfig.AUTO_REACT_GROUP, enabled(userConfig.AUTO_REACT_GROUP_CHANNEL, true));
    const reactChannel = enabled(userConfig.AUTO_REACT_CHANNEL, enabled(userConfig.AUTO_REACT_GROUP_CHANNEL, true));
    if (!fromMe && ((group && reactGroup) || (channel && reactChannel))) {
      const savedEmojis = Array.isArray(userConfig.AUTO_REACT_EMOJIS) ? userConfig.AUTO_REACT_EMOJIS : [];
      // Remove the retired crystal-ball reaction from old saved preferences.
      const emojis = [...new Set(savedEmojis.filter(emoji => emoji && emoji !== '🔮'))];
      const reactionPool = emojis.length ? emojis : DEFAULT_REACTIONS;
      const emoji = reactionPool[Math.floor(Math.random() * reactionPool.length)];
      await socket.sendMessage(jid, { react: { text: emoji, key: msg.key } }).catch(error => {
        console.warn('[AUTO REACT] Reaction failed:', error.message);
      });
    }

    if (channel || (!group && !jid.endsWith('@s.whatsapp.net'))) return;
    const presence = enabled(userConfig.AUTO_RECORDING) ? 'recording' :
      enabled(userConfig.AUTO_TYPING) ? 'composing' : null;
    if (!presence || typeof socket.sendPresenceUpdate !== 'function') return;

    try {
      await socket.sendPresenceUpdate(presence, jid);
      const currentTimers = timers.get(socket) || new Map();
      const old = currentTimers.get(jid);
      if (old) clearTimeout(old);
      const timer = setTimeout(() => {
        socket.sendPresenceUpdate('paused', jid).catch(() => {});
        currentTimers.delete(jid);
      }, 2500);
      timer.unref?.();
      currentTimers.set(jid, timer);
      timers.set(socket, currentTimers);
    } catch (error) {
      console.warn('[AUTO PRESENCE] Could not update presence:', error.message);
    }
  }
};
