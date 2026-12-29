'use strict';

const { redDragon } = require('../lib/response-style');

const WAITING_TTL_MS = 30 * 60 * 1000;
const CHAT_IDLE_TTL_MS = 60 * 60 * 1000;
const MAX_ROOMS_PER_SOCKET = 500;
const MAX_RELAY_TEXT_LENGTH = 4000;
const MAX_SEEN_MESSAGE_IDS = 200;
const socketStates = new WeakMap();

function privateChatJid(jid) {
  return typeof jid === 'string' && (
    jid.endsWith('@s.whatsapp.net') ||
    jid.endsWith('@lid') ||
    jid.endsWith('@c.us')
  );
}

function getMessageText(message) {
  let content = message?.message;
  for (let depth = 0; content && depth < 5; depth++) {
    const wrapped = content.ephemeralMessage?.message ||
      content.viewOnceMessage?.message ||
      content.viewOnceMessageV2?.message ||
      content.documentWithCaptionMessage?.message;
    if (!wrapped) break;
    content = wrapped;
  }

  return content?.conversation ||
    content?.extendedTextMessage?.text ||
    content?.imageMessage?.caption ||
    content?.videoMessage?.caption ||
    content?.documentMessage?.caption ||
    '';
}

function roomForParticipant(state, participant) {
  const roomId = state.byParticipant.get(participant);
  return roomId ? state.rooms.get(roomId) || null : null;
}

function removeRoom(state, room) {
  state.rooms.delete(room.id);
  if (state.byParticipant.get(room.a) === room.id) state.byParticipant.delete(room.a);
  if (state.byParticipant.get(room.b) === room.id) state.byParticipant.delete(room.b);
}

function sendNotice(socket, jid, title, lines, footer) {
  if (!jid) return Promise.resolve();
  return socket.sendMessage(jid, { text: redDragon(title, lines, footer) });
}

function createSocketState(socket) {
  const state = {
    rooms: new Map(),
    byParticipant: new Map(),
    nextId: 1,
    onMessages: null,
    onConnectionUpdate: null
  };

  state.onMessages = ({ messages } = {}) => {
    for (const message of messages || []) {
      relayIncoming(socket, state, message).catch(error => {
        console.error('Anonymous chat relay failed:', error.message);
      });
    }
  };

  state.onConnectionUpdate = ({ connection } = {}) => {
    if (connection !== 'close') return;
    socket.ev.off('messages.upsert', state.onMessages);
    socket.ev.off('connection.update', state.onConnectionUpdate);
    state.rooms.clear();
    state.byParticipant.clear();
    socketStates.delete(socket);
  };

  socket.ev.on('messages.upsert', state.onMessages);
  socket.ev.on('connection.update', state.onConnectionUpdate);
  socketStates.set(socket, state);
  return state;
}

function getSocketState(socket) {
  return socketStates.get(socket) || createSocketState(socket);
}

function pruneExpiredRooms(socket, state) {
  const now = Date.now();
  for (const room of state.rooms.values()) {
    if (room.expiresAt > now) continue;
    removeRoom(state, room);
    const members = [room.a, room.b].filter(Boolean);
    for (const jid of members) {
      sendNotice(socket, jid, 'ANONYMOUS CHAT', [
        'This chat session timed out after being idle.',
        'Use .start to find a new chat partner.'
      ]).catch(() => {});
    }
  }
}

async function relayIncoming(socket, state, message) {
  const from = message?.key?.remoteJid;
  if (!from || !privateChatJid(from) || message?.key?.fromMe) return;

  const participant = message.key.participant || from;
  pruneExpiredRooms(socket, state);
  const room = roomForParticipant(state, participant);
  if (!room || room.state !== 'CHATTING') return;

  const text = getMessageText(message);
  const trimmed = String(text || '').trim();
  if (!trimmed) return;

  // Bot commands should be handled by the bot, not forwarded to the other user.
  if (room.prefix && trimmed.startsWith(room.prefix)) return;

  const recipient = room.a === participant ? room.b : room.b === participant ? room.a : '';
  if (!recipient) return;

  const messageId = message.key.id;
  if (messageId) {
    const seenKey = `${participant}:${messageId}`;
    if (room.seenMessageIds.has(seenKey)) return;
    room.seenMessageIds.add(seenKey);
    if (room.seenMessageIds.size > MAX_SEEN_MESSAGE_IDS) {
      room.seenMessageIds.delete(room.seenMessageIds.values().next().value);
    }
  }

  room.expiresAt = Date.now() + CHAT_IDLE_TTL_MS;
  await socket.sendMessage(recipient, {
    text: String(text).slice(0, MAX_RELAY_TEXT_LENGTH)
  });
}

module.exports = {
  commands: ['start', 'leave', 'next'],

  async run(ctx) {
    const { socket, from, msg, command, sender, prefix, footer, isGroup } = ctx;
    const action = String(command || '').toLowerCase();

    if (!['start', 'leave', 'next'].includes(action)) return;
    if (!socket?.ev?.on || typeof socket.sendMessage !== 'function') {
      await sendNotice(socket, from, 'ANONYMOUS CHAT', ['This Baileys session does not support anonymous chat.'], footer);
      return;
    }
    if (isGroup || !privateChatJid(from)) {
      await sendNotice(socket, from, 'ANONYMOUS CHAT', ['Use these commands in a private chat with the bot.'], footer);
      return;
    }

    const participant = sender || msg?.key?.participant || from;
    if (!participant || participant === socket.user?.id) {
      await sendNotice(socket, from, 'ANONYMOUS CHAT', ['Could not identify this private-chat participant.'], footer);
      return;
    }

    const state = getSocketState(socket);
    pruneExpiredRooms(socket, state);
    let room = roomForParticipant(state, participant);

    if (action === 'leave' || action === 'next') {
      if (!room) {
        await sendNotice(socket, from, 'ANONYMOUS CHAT', [
          'You are not currently in an anonymous chat.',
          'Use .start to find a partner.'
        ], footer);
        return;
      }

      const other = room.a === participant ? room.b : room.a;
      removeRoom(state, room);
      await sendNotice(socket, from, 'ANONYMOUS CHAT', ['You left the anonymous chat.'], footer);
      if (other) {
        await sendNotice(socket, other, 'ANONYMOUS CHAT', [
          'The other participant left the anonymous chat.',
          'Use .start to find another partner.'
        ]);
      }
      if (action === 'leave') return;
    }

    // `next` first exits the current room, then follows the normal matching flow.
    room = roomForParticipant(state, participant);
    if (room) {
      await sendNotice(socket, from, 'ANONYMOUS CHAT', [
        'You are already in an anonymous chat.',
        'Use .next to find someone else or .leave to exit.'
      ], footer);
      return;
    }

    let waitingRoom = null;
    for (const candidate of state.rooms.values()) {
      if (candidate.state === 'WAITING' && candidate.a !== participant) {
        waitingRoom = candidate;
        break;
      }
    }

    if (waitingRoom) {
      waitingRoom.b = participant;
      waitingRoom.state = 'CHATTING';
      waitingRoom.prefix = prefix || waitingRoom.prefix || '';
      waitingRoom.expiresAt = Date.now() + CHAT_IDLE_TTL_MS;
      state.byParticipant.set(participant, waitingRoom.id);

      const pairedLines = [
        'You are connected. Send text messages here to chat anonymously.',
        'Use .next to find another partner or .leave to exit.',
        'Only text and message captions are relayed; avoid sharing identifying details.'
      ];
      await sendNotice(socket, waitingRoom.a, 'ANONYMOUS CHAT', pairedLines);
      await sendNotice(socket, from, 'ANONYMOUS CHAT', pairedLines, footer);
      return;
    }

    if (state.rooms.size >= MAX_ROOMS_PER_SOCKET) {
      await sendNotice(socket, from, 'ANONYMOUS CHAT', [
        'The anonymous chat queue is currently full.',
        'Please try again later.'
      ], footer);
      return;
    }

    const id = String(state.nextId++);
    const waiting = {
      id,
      a: participant,
      b: '',
      state: 'WAITING',
      prefix: prefix || '',
      expiresAt: Date.now() + WAITING_TTL_MS,
      seenMessageIds: new Set()
    };
    state.rooms.set(id, waiting);
    state.byParticipant.set(participant, id);
    await sendNotice(socket, from, 'ANONYMOUS CHAT', [
      'You are in the anonymous chat queue.',
      'You will be notified when someone joins. Use .leave to cancel.',
      'The queue expires after 30 minutes.'
    ], footer);
  }
};
