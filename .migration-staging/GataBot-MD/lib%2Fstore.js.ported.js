'use strict';

const fs = require('fs');
const path = require('path');
const { initAuthCreds, BufferJSON, proto } = require('@whiskeysockets/baileys');

function bind(conn) {
  if (!conn || !conn.ev || typeof conn.ev.on !== 'function') {
    throw new TypeError('bind(conn) requires a Baileys socket with an event emitter.');
  }

  if (!conn.chats) conn.chats = {};

  const decodeJid = (jid) => typeof conn.decodeJid === 'function' ? conn.decodeJid(jid) : jid;
  const isUsableId = (id) => Boolean(id && id !== 'status@broadcast');
  const getGroupMetadata = async (id) => {
    if (typeof conn.groupMetadata !== 'function') return null;
    try {
      return await conn.groupMetadata(id);
    } catch (_) {
      return null;
    }
  };

  function updateNameToDb(payload) {
    if (!payload) return;
    try {
      const contacts = payload.contacts || payload;
      if (!Array.isArray(contacts)) return;

      for (const contact of contacts) {
        if (!contact || !contact.id) continue;
        const id = decodeJid(contact.id);
        if (!isUsableId(id)) continue;

        const current = conn.chats[id] || { ...contact, id };
        conn.chats[id] = {
          ...current,
          ...contact,
          id,
          ...(id.endsWith('@g.us')
            ? { subject: contact.subject || contact.name || current.subject || '' }
            : { name: contact.notify || contact.name || current.name || current.notify || '' })
        };
      }
    } catch (error) {
      console.error(error);
    }
  }

  conn.ev.on('contacts.upsert', updateNameToDb);
  conn.ev.on('groups.update', updateNameToDb);
  conn.ev.on('contacts.set', updateNameToDb);

  conn.ev.on('chats.set', async ({ chats } = {}) => {
    try {
      if (!Array.isArray(chats)) return;
      for (const chat of chats) {
        if (!chat || !chat.id) continue;
        const id = decodeJid(chat.id);
        if (!isUsableId(id)) continue;
        const isGroup = id.endsWith('@g.us');
        const current = conn.chats[id] || (conn.chats[id] = { id });
        current.isChats = !chat.readOnly;
        if (chat.name) current[isGroup ? 'subject' : 'name'] = chat.name;

        if (isGroup) {
          const metadata = await getGroupMetadata(id);
          if (chat.name || metadata?.subject) current.subject = chat.name || metadata.subject;
          if (metadata) current.metadata = metadata;
        }
      }
    } catch (error) {
      console.error(error);
    }
  });

  conn.ev.on('group-participants.update', async ({ id, participants } = {}) => {
    if (!id) return;
    try {
      id = decodeJid(id);
      if (!isUsableId(id)) return;
      const current = conn.chats[id] || (conn.chats[id] = { id });
      current.isChats = true;
      if (Array.isArray(participants)) current.participants = participants;
      const metadata = await getGroupMetadata(id);
      if (!metadata) return;
      current.subject = metadata.subject;
      current.metadata = metadata;
    } catch (error) {
      console.error(error);
    }
  });

  conn.ev.on('groups.update', async (updates) => {
    try {
      if (!Array.isArray(updates)) return;
      for (const update of updates) {
        if (!update || !update.id) continue;
        const id = decodeJid(update.id);
        if (!isUsableId(id) || !id.endsWith('@g.us')) continue;
        const current = conn.chats[id] || (conn.chats[id] = { id });
        current.isChats = true;
        const metadata = await getGroupMetadata(id);
        if (metadata) current.metadata = metadata;
        if (update.subject || metadata?.subject) current.subject = update.subject || metadata.subject;
      }
    } catch (error) {
      console.error(error);
    }
  });

  conn.ev.on('chats.upsert', (updates) => {
    try {
      const entries = Array.isArray(updates) ? updates : [updates];
      for (const update of entries) {
        if (!update || !update.id) continue;
        const id = decodeJid(update.id);
        if (!isUsableId(id)) continue;
        conn.chats[id] = { ...(conn.chats[id] || {}), ...update, id, isChats: true };
        if (id.endsWith('@g.us') && typeof conn.insertAllGroup === 'function') {
          Promise.resolve(conn.insertAllGroup()).catch(() => null);
        }
      }
    } catch (error) {
      console.error(error);
    }
  });

  conn.ev.on('presence.update', ({ id, presences } = {}) => {
    try {
      if (!presences || typeof presences !== 'object') return;
      const sender = Object.keys(presences)[0] || id;
      if (!sender) return;
      const decodedSender = decodeJid(sender);
      if (!isUsableId(decodedSender)) return;
      const presence = presences[sender]?.lastKnownPresence || 'composing';
      const current = conn.chats[decodedSender] || (conn.chats[decodedSender] = { id: sender });
      current.presences = presence;

      if (id && id.endsWith('@g.us')) {
        const group = conn.chats[id] || (conn.chats[id] = { id });
        group.isChats = true;
      }
    } catch (error) {
      console.error(error);
    }
  });
}

const KEY_MAP = {
  'pre-key': 'preKeys',
  session: 'sessions',
  'sender-key': 'senderKeys',
  'app-state-sync-key': 'appStateSyncKeys',
  'app-state-sync-version': 'appStateVersions',
  'sender-key-memory': 'senderKeyMemory'
};

function useSingleFileAuthState(filename, logger) {
  if (typeof filename !== 'string' || filename.length === 0) {
    throw new TypeError('A local filename is required for the auth-state file.');
  }

  let creds;
  let keys = {};
  let saveCount = 0;

  const saveState = (forceSave) => {
    logger?.trace?.('saving auth state');
    saveCount += 1;
    if (!forceSave && saveCount <= 5) return;

    const directory = path.dirname(path.resolve(filename));
    const temporaryFile = path.join(directory, `.${path.basename(filename)}.${process.pid}.${Date.now()}.tmp`);
    try {
      const serialized = JSON.stringify({ creds, keys }, BufferJSON.replacer, 2);
      fs.writeFileSync(temporaryFile, serialized, { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(temporaryFile, filename);
      try {
        fs.chmodSync(filename, 0o600);
      } catch (_) {
        // Some filesystems do not support POSIX permissions.
      }
      saveCount = 0;
    } catch (error) {
      try {
        if (fs.existsSync(temporaryFile)) fs.unlinkSync(temporaryFile);
      } catch (_) {
        // Preserve the original write error.
      }
      throw error;
    }
  };

  if (fs.existsSync(filename)) {
    const result = JSON.parse(fs.readFileSync(filename, { encoding: 'utf8' }), BufferJSON.reviver);
    creds = result.creds;
    keys = result.keys || {};
  } else {
    creds = initAuthCreds();
  }

  return {
    state: {
      creds,
      keys: {
        get: (type, ids) => {
          const key = KEY_MAP[type];
          if (!key || !Array.isArray(ids)) return {};
          return ids.reduce((dict, id) => {
            let value = keys[key]?.[id];
            if (value) {
              if (type === 'app-state-sync-key') value = proto.AppStateSyncKeyData.fromObject(value);
              dict[id] = value;
            }
            return dict;
          }, {});
        },
        set: (data) => {
          if (!data || typeof data !== 'object') return;
          for (const type of Object.keys(data)) {
            const key = KEY_MAP[type];
            if (!key || !data[type] || typeof data[type] !== 'object') continue;
            keys[key] = keys[key] || {};
            Object.assign(keys[key], data[type]);
          }
          saveState();
        }
      }
    },
    saveState
  };
}

module.exports = { bind, useSingleFileAuthState };
