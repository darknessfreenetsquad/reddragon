'use strict';

const { redDragon } = require('../lib/response-style');
const roomsBySocket = new WeakMap();
const MAX_WAIT_MS = 10 * 60 * 1000;

function rooms(socket) {
  if (!roomsBySocket.has(socket)) roomsBySocket.set(socket, new Map());
  return roomsBySocket.get(socket);
}
function findRoom(map, jid) {
  return [...map.values()].find(room => room.a === jid || room.b === jid);
}

module.exports = {
  commands: ['start', 'next', 'leave'],
  async run(ctx) {
    const { socket, from, msg, command, sender, footer } = ctx;
    if (String(from).endsWith('@g.us')) {
      await socket.sendMessage(from, { text: redDragon('ANONYMOUS CHAT', ['Use these commands in a private chat, not a group.'], footer) }, { quoted: msg });
      return;
    }
    const map = rooms(socket);
    let current = findRoom(map, sender);
    if (current) {
      const partner = current.a === sender ? current.b : current.a;
      if (partner) await socket.sendMessage(partner, { text: redDragon('ANONYMOUS CHAT', ['Your anonymous partner has left the chat.'], footer) }).catch(() => {});
      map.delete(current.id);
      current = null;
    }
    if (command === 'leave') {
      await socket.sendMessage(from, { text: redDragon('ANONYMOUS CHAT', ['You have left anonymous chat.'], footer) }, { quoted: msg });
      return;
    }
    if (command === 'next') {
      await socket.sendMessage(from, { text: redDragon('ANONYMOUS CHAT', ['You left your previous chat. Searching for a new partner...'], footer) }, { quoted: msg });
    }
    const waiting = [...map.values()].find(room => !room.b && room.a !== sender && Date.now() - room.createdAt < MAX_WAIT_MS);
    if (waiting) {
      waiting.b = sender;
      await socket.sendMessage(waiting.a, { text: redDragon('ANONYMOUS CHAT', ['A partner has connected. Send a message to chat.', 'Use .next to change partner or .leave to exit.'], footer) });
      await socket.sendMessage(from, { text: redDragon('ANONYMOUS CHAT', ['You are connected to an anonymous partner.', 'Send a message to chat.', 'Use .next to change partner or .leave to exit.'], footer) }, { quoted: msg });
    } else {
      const id = Date.now() + '-' + Math.random().toString(36).slice(2);
      map.set(id, { id, a: sender, b: null, createdAt: Date.now() });
      await socket.sendMessage(from, { text: redDragon('ANONYMOUS CHAT', ['You are in the waiting room. We will connect you when someone is available.', 'Use .leave to cancel.'], footer) }, { quoted: msg });
    }
  },
  async onMessage(socket, msg, body, sender, fromMe, footer) {
    if (!body || fromMe || !sender || body.startsWith('.')) return;
    const map = rooms(socket);
    const room = findRoom(map, sender);
    if (!room || !room.b) return;
    const peer = room.a === sender ? room.b : room.a;
    const text = String(body).slice(0, 4000);
    await socket.sendMessage(peer, { text: redDragon('ANONYMOUS MESSAGE', [text], footer || 'RED XMD') }).catch(error => {
      console.warn('[ANONYMOUS CHAT] Relay failed:', error.message);
    });
  }
};
