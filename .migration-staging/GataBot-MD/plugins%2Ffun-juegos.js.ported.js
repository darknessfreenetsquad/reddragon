'use strict';

// Safe entertainment commands ported from GataBot-MD/plugins/fun-juegos.js.
// The original doxxing simulation, sensitive-attribute ratings, and abusive
// sexual/identity-based rankings are deliberately not registered; see the
// adjacent .disabled.md quarantine note.
let redDragon;
try {
  ({ redDragon } = require('../../lib/response-style'));
} catch (_) {
  redDragon = null;
}

const commands = [
  'amistad', 'amigorandom',
  'formarpareja', 'formarparejas',
  'personalidad',
  'pregunta', 'preguntas', 'apakah',
  'ship', 'shippear', 'love',
  'ruletas', 'ruleta', 'suerte',
  'topotakus',
  'topintegrantes', 'topintegrante',
  'topfamosos', 'topfamos@s',
  'topparejas', 'top5parejas',
  'sorteo'
];

const commandSet = new Set(commands);
const randomItem = (items) => items[Math.floor(Math.random() * items.length)];

function getMessageText(msg) {
  const message = msg?.message || {};
  return message.conversation
    || message.extendedTextMessage?.text
    || message.imageMessage?.caption
    || message.videoMessage?.caption
    || msg?.text
    || '';
}

function parseInput(ctx) {
  const prefix = String(ctx.prefix || '.');
  const body = getMessageText(ctx.msg).trim();
  let payload = body.startsWith(prefix) ? body.slice(prefix.length).trim() : body;
  let command = String(ctx.command || ctx.cmd || '').toLowerCase();
  if (!command) {
    const firstSpace = payload.search(/\s/);
    command = (firstSpace < 0 ? payload : payload.slice(0, firstSpace)).toLowerCase();
    payload = firstSpace < 0 ? '' : payload.slice(firstSpace).trim();
  } else if (payload.toLowerCase().startsWith(command)) {
    payload = payload.slice(command.length).trim();
  }
  const args = Array.isArray(ctx.args) ? ctx.args.join(' ').trim() : '';
  return { command, text: args || payload, prefix };
}

function participantsOf(ctx) {
  return (ctx.groupMetadata?.participants || [])
    .map((participant) => participant.id || participant.jid)
    .filter((jid) => typeof jid === 'string' && jid.length > 0);
}

function shuffled(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function mentionLabel(jid) {
  return `@${jid.split('@')[0]}`;
}

function format(title, lines, ctx) {
  if (redDragon) {
    try {
      return redDragon(title, lines, ctx.footer || '');
    } catch (_) {
      // Keep entertainment commands available if theming cannot be loaded.
    }
  }
  const footer = typeof ctx.footer === 'string' && ctx.footer ? `\n\n${ctx.footer}` : '';
  return `*${title}*\n${lines.filter(Boolean).join('\n')}${footer}`;
}

async function send(ctx, title, lines, mentions = []) {
  const text = format(title, lines, ctx);
  return ctx.socket.sendMessage(ctx.from, { text, mentions }, { quoted: ctx.msg });
}

async function run(ctx) {
  const { command, text } = parseInput(ctx);
  if (!commandSet.has(command)) return;

  const isGroup = Boolean(ctx.isGroup);
  const members = participantsOf(ctx);
  const needGroup = ['amistad', 'amigorandom', 'formarpareja', 'formarparejas', 'topotakus', 'topintegrantes', 'topintegrante', 'topfamosos', 'topfamos@s', 'topparejas', 'top5parejas', 'sorteo'].includes(command);
  if (needGroup && (!isGroup || members.length === 0)) {
    return send(ctx, 'Group game', ['This command needs an active group with available participants.']);
  }

  if (command === 'amistad' || command === 'amigorandom') {
    const pair = shuffled(members).slice(0, 2);
    if (pair.length < 2) return send(ctx, 'Friendship match', ['At least two group participants are needed.']);
    return send(ctx, 'Friendship match', [`${mentionLabel(pair[0])} and ${mentionLabel(pair[1])}: say hello and see if a new friendship starts!`], pair);
  }

  if (command === 'formarpareja' || command === 'formarparejas') {
    const pair = shuffled(members).slice(0, 2);
    if (pair.length < 2) return send(ctx, 'Just-for-fun pairing', ['At least two group participants are needed.']);
    return send(ctx, 'Just-for-fun pairing', [`Today’s playful match: ${mentionLabel(pair[0])} + ${mentionLabel(pair[1])} 💍`], pair);
  }

  if (command === 'personalidad') {
    if (!text) return send(ctx, 'Personality game', ['Provide a name, for example: personality Alex.']);
    const traits = [
      ['Kind-hearted', 'Bold', 'Generous', 'Thoughtful', 'Curious', 'Quietly confident', 'Easygoing'],
      ['Usually daydreaming', 'Always sharing a story', 'Into music', 'A night owl', 'Ready for an adventure', 'The group’s planner'],
      ['Quick thinker', 'Creative problem-solver', 'Impressively patient', 'Naturally funny', 'Full of ideas']
    ];
    return send(ctx, 'Personality game', [
      `Name: ${text}`,
      `Vibe: ${randomItem(traits[0])}`,
      `Often: ${randomItem(traits[1])}`,
      `Special skill: ${randomItem(traits[2])}`
    ]);
  }

  if (command === 'pregunta' || command === 'preguntas' || command === 'apakah') {
    if (!text) return send(ctx, 'Ask a question', [`Example: ${ctx.prefix || '.'}${command} Will it rain today?`]);
    const answers = ['Yes', 'Probably', 'Maybe', 'Unlikely', 'No', 'The future is unclear', 'Ask again later'];
    return send(ctx, 'Question game', [`Question: ${text}`, `Playful answer: ${randomItem(answers)}`]);
  }

  if (command === 'ship' || command === 'shippear') {
    const names = text.split(/\s+/).filter(Boolean);
    if (names.length < 2) return send(ctx, 'Playful compatibility', ['Enter two names, for example: ship Alex Sam.']);
    const score = Math.floor(Math.random() * 101);
    return send(ctx, 'Playful compatibility', [`${names[0]} + ${names.slice(1).join(' ')}: ${score}% compatibility (for fun only).`]);
  }

  if (command === 'love') {
    if (!text) return send(ctx, 'Love meter', [`Example: ${ctx.prefix || '.'}love Alex`]);
    return send(ctx, 'Love meter', [`${text}: ${Math.floor(Math.random() * 101)}% affection — just a random game result.`]);
  }

  if (command === 'ruletas' || command === 'ruleta' || command === 'suerte') {
    const outcomes = ['A lucky day is ahead.', 'Small wins come from patience.', 'Try again later; luck is taking a break.', 'A pleasant surprise may be near.', 'Your best bet is teamwork.'];
    return send(ctx, 'Luck wheel', [randomItem(outcomes), 'This is entertainment only; it does not change balances, rank, or account status.']);
  }

  if (command === 'topotakus' || command === 'topintegrantes' || command === 'topintegrante' || command === 'topfamosos' || command === 'topfamos@s') {
    const title = command === 'topotakus'
      ? 'Random otaku picks'
      : command.startsWith('topfamos') ? 'Random group spotlight' : 'Random group MVP picks';
    const picks = shuffled(members).slice(0, 10);
    const mentions = picks;
    const lines = picks.map((jid, index) => `${index + 1}. ${mentionLabel(jid)}`);
    return send(ctx, title, lines.length ? lines : ['No participants are available.'], mentions);
  }

  if (command === 'topparejas' || command === 'top5parejas') {
    const picks = shuffled(members).slice(0, 10);
    if (picks.length < 2) return send(ctx, 'Random pairs', ['At least two group participants are needed.']);
    const lines = [];
    for (let index = 0; index + 1 < picks.length; index += 2) {
      lines.push(`${lines.length + 1}. ${mentionLabel(picks[index])} + ${mentionLabel(picks[index + 1])}`);
    }
    return send(ctx, 'Random pairs', lines, picks.slice(0, lines.length * 2));
  }

  if (command === 'sorteo') {
    const winner = randomItem(members);
    return send(ctx, 'Just-for-fun draw', [`Congratulations, ${mentionLabel(winner)}! You were selected at random.`], [winner]);
  }
}

module.exports = { commands, run };
