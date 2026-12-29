'use strict';

const { redDragon } = require('../../lib/response-style');

const commands = [
  'futurarelacion',
  'pareja',
  'elegirpareja',
  'serpareja',
  'sersupareja',
  'couple'
];

const loveNotes = [
  'Sometimes I do not like being alone. I do not want just anyone beside me; I want you.',
  'I just realized you are everything I have been looking for. Would you be my partner?',
  'I am grateful to my eyes, because they led me to you.',
  'Could I send you my résumé? I would like to apply for the role of your partner.',
  'I may not be perfect, but I am sure I can make you happy with love and care. What do you think?',
  'I am an ordinary person with plenty of flaws, but I promise to do my best for you. Will you accept my love?',
  'I have liked you for a long time, but I never dared to say it. I want you to be my partner.',
  'I cannot keep this to myself any longer: I love you. Will you be with me?',
  'I want to make you laugh and smile every day. Will you be my partner?',
  'I have had feelings for you for a long time. If you do not mind, would you be with me?',
  'I look at you and see the rest of my life before my eyes.',
  'I may not have everything, but I have enough love for you.',
  'I liked you from the start. Your simplicity is special to me, and you would be special in my heart.',
  'I am truly in love with you. Will you be mine?',
  'I have always liked you, and I enjoy longing for you more than you might expect.',
  'I do not want you to be the sun, far away, or the air everyone shares. I want you close to me, like the blood in my veins.',
  'I do not know how long I have, but I know my love for you is forever.',
  'I truly enjoyed our time together today. We have known each other for a long time, and I want you to know that I love you.',
  'I have imagined us building a home and living together for the rest of our lives. Would you be my partner?',
  'I have been preparing myself to say this: I want to be with you.',
  'I know we are not the same age, but may I spend the rest of my life with you?',
  'We have been friends for a long time. I hope it is okay that I like you. Whatever your answer, I will accept it.',
  'I could not say this directly, so here is my clue: I like you. If you understand, perhaps we can be together.',
  'Am I too foolish, or are you so captivating that you have made me fall for you?',
  'Being by your side is the most beautiful gift. Will you be my partner?',
  'With my family’s blessing, would you like to be my partner?',
  'What if we became a team of thieves? I would steal your heart, and you could steal mine.',
  'Happiness is when you and I become us.',
  'If things do not work out tomorrow, I can apply to be your partner. Then I will always have a reason to think of you.',
  'Let me make you happy forever. You only have to do one thing: fall in love with me.',
  'May all my joy be yours and all your sadness be mine. May the whole world be yours, while you are mine.',
  'Let the past stay in the past. Will you be my future?',
  'Could you give me directions to your heart? I seem to have gotten lost in your eyes.',
  'I am not seeking a throne or treasure; I am hoping for your love in return.',
  'You make me laugh even on my darkest days, and that makes everything feel lighter. I want to be yours.',
  'My love for you is sincere and comes from the bottom of my heart.',
  'My love for you is like counting from five to ten: there is no second choice. I want you to be the one in my heart.',
  'Whoever dares to hurt you will have to answer to me. I will care for you, if you will be my partner.',
  'Go outside and look at the moon tonight. It is lovely, but it would be even more beautiful if I were beside you. Shall we be together?'
];

function getMessageText(msg) {
  const message = msg?.message || {};
  return message.conversation ||
    message.extendedTextMessage?.text ||
    message.imageMessage?.caption ||
    message.videoMessage?.caption || '';
}

function getCommand(ctx) {
  if (typeof ctx.command === 'string') return ctx.command.toLowerCase();
  const raw = getMessageText(ctx.msg).trim();
  const escapedPrefix = String(ctx.prefix || '.').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = raw.match(new RegExp(`^${escapedPrefix}([^\\s]+)`));
  return match ? match[1].toLowerCase() : '';
}

function normalizeJid(value) {
  if (typeof value !== 'string') return '';
  const cleaned = value.trim().replace(/^@/, '');
  if (cleaned.includes('@')) return cleaned;
  const digits = cleaned.replace(/\D/g, '');
  return digits ? `${digits}@s.whatsapp.net` : '';
}

function getContextInfo(msg) {
  const message = msg?.message || {};
  return message.extendedTextMessage?.contextInfo ||
    message.imageMessage?.contextInfo ||
    message.videoMessage?.contextInfo || {};
}

function displayNumber(jid) {
  return String(jid || '').split('@')[0];
}

function randomItem(items) {
  return items[Math.floor(Math.random() * items.length)];
}

async function run(ctx) {
  const {
    socket,
    from,
    msg,
    args = [],
    prefix = '.',
    footer = '',
    isGroup,
    groupMetadata
  } = ctx;

  const send = async (title, lines, mentions = []) => {
    const text = redDragon(title, lines, footer);
    return socket.sendMessage(from, { text, mentions }, msg ? { quoted: msg } : undefined);
  };

  if (!isGroup || !groupMetadata) {
    return send('Group only', ['This command can only be used in a group chat.']);
  }

  const participants = Array.isArray(groupMetadata.participants)
    ? groupMetadata.participants
    : [];
  const memberJids = participants
    .map(participant => participant.id || participant.jid)
    .filter(Boolean);
  const sender = msg?.key?.participant || msg?.participant || msg?.key?.remoteJid;
  const botJid = socket?.user?.id || socket?.user?.jid || '';
  if (!sender) return send('Could not identify you', ['Please try again in a moment.']);

  const command = getCommand(ctx);
  const argList = Array.isArray(args) ? args : String(args || '').trim().split(/\s+/).filter(Boolean);
  const contextInfo = getContextInfo(msg);
  const mentionedJids = Array.isArray(contextInfo.mentionedJid)
    ? contextInfo.mentionedJid
    : [];
  const quotedSender = contextInfo.participant || '';

  // This alias produces a random pair and does not change anyone's relationship data.
  if (command === 'futurarelacion' && argList.length === 0 && mentionedJids.length === 0 && !quotedSender) {
    const eligible = [...new Set(memberJids)].filter(jid => jid !== botJid);
    if (eligible.length < 2) {
      return send('Future couple', ['At least two other group members are needed for a random match.']);
    }
    const firstIndex = Math.floor(Math.random() * eligible.length);
    const first = eligible[firstIndex];
    const remaining = eligible.filter(jid => jid !== first);
    const second = randomItem(remaining);
    const caption = [
      'A FUTURE COUPLE',
      `@${displayNumber(first)} 💞 @${displayNumber(second)}`,
      '',
      'A LOVE NOTE',
      randomItem(loveNotes)
    ];
    return send('Future couple', caption, [first, second]);
  }

  const targetInput = argList.find(value => value && !value.startsWith(prefix)) || '';
  const target = mentionedJids[0] || normalizeJid(targetInput) || quotedSender;
  if (!target) {
    return send('Choose a partner', [
      `Tag someone or reply to their message with ${prefix}pareja.`,
      'You can also use the futurarelacion command for a random match.'
    ]);
  }

  const targetIsMember = memberJids.some(jid => jid === target);
  if (!targetIsMember) {
    return send('Member not found', ['The person must be a current member of this group.'], [target]);
  }
  if (target === sender) {
    return send('You cannot choose yourself', ['Choose another group member.']);
  }
  if (botJid && target === botJid) {
    return send('I cannot be your partner', ['Please choose another group member.']);
  }

  const users = global.db?.data?.users;
  const senderProfile = users?.[sender];
  const targetProfile = users?.[target];
  if (!senderProfile || !targetProfile) {
    return send('Profile unavailable', ['One of the selected members does not have a stored RPG profile yet.']);
  }

  const currentPartner = senderProfile.pasangan || '';
  if (currentPartner && currentPartner !== target) {
    const currentProfile = users[currentPartner];
    if (currentProfile?.pasangan === sender) {
      return send('You are already in a relationship', [
        `Your current partner is @${displayNumber(currentPartner)}.`,
        `To end that relationship, use ${prefix}terminar @partner if that command is available.`
      ], [currentPartner]);
    }
  }

  const targetPartner = targetProfile.pasangan || '';
  if (targetPartner && targetPartner !== sender) {
    const partnerProfile = users[targetPartner];
    if (partnerProfile?.pasangan === target) {
      return send('They are already in a relationship', [
        `@${displayNumber(target)} is already paired with @${displayNumber(targetPartner)}. Please choose someone else.`
      ], [target, targetPartner]);
    }
  }

  if (targetPartner === sender) {
    // The other member already proposed; complete the reciprocal RPG relationship.
    senderProfile.pasangan = target;
    targetProfile.pasangan = sender;
    return send('Relationship confirmed', [
      `Congratulations! @${displayNumber(sender)} and @${displayNumber(target)} are now officially together.`,
      'Wishing you both happiness!'
    ], [sender, target]);
  }

  if (currentPartner === target) {
    return send('Proposal already pending', [
      `You have already invited @${displayNumber(target)}. Please wait for their response.`
    ], [target]);
  }

  // Preserve the source plugin's pending-pair convention, which is consumed by
  // companion accept/reject commands; this writes only the sender's RPG profile.
  senderProfile.pasangan = target;
  return send('Invitation sent', [
    randomItem(loveNotes),
    '',
    `You invited @${displayNumber(target)} to be your partner. Please wait for their response.`,
    `They can accept or decline using the companion relationship commands, if installed.`
  ], [target]);
}

module.exports = { commands, run };
