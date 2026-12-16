'use strict';

const { generateWAMessageFromContent, proto } = require('@whiskeysockets/baileys');

function makeQuickReply(label, id) {
  return {
    name: 'quick_reply',
    buttonParamsJson: JSON.stringify({
      display_text: String(label).slice(0, 25),
      id: String(id)
    })
  };
}

async function sendQuickReplyButtons(socket, jid, options = {}) {
  const {
    text = 'Choose an option:',
    title = 'RED XMD',
    subtitle = '',
    footer = 'RedDragon',
    buttons = [],
    image,
    quoted
  } = options;

  const choices = buttons.map(button => ({
    label: button.label || button.buttonText?.displayText || button.text,
    id: button.id || button.buttonId
  })).filter(button => button.label && button.id).slice(0, 10);

  if (!choices.length) {
    await socket.sendMessage(jid, { text }, { quoted });
    return { method: 'text' };
  }

  const nativeButtons = choices.map(button => makeQuickReply(button.label, button.id));

  if (image) {
    try {
      await socket.sendMessage(jid, {
        image,
        caption: text,
        title,
        subtitle,
        footer,
        interactiveButtons: nativeButtons
      }, { quoted });
      return { method: 'interactive-image-buttons' };
    } catch (imageError) {
      console.warn('[BUTTONS] Image-and-buttons message failed; trying text-and-buttons:', imageError.message);
    }
  }

  try {
    if (!generateWAMessageFromContent || !proto?.Message?.InteractiveMessage) {
      throw new Error('This Baileys build does not expose native interactive message helpers.');
    }

    const interactiveMessage = proto.Message.InteractiveMessage.create({
      body: proto.Message.InteractiveMessage.Body.create({ text }),
      footer: proto.Message.InteractiveMessage.Footer.create({ text: footer }),
      header: proto.Message.InteractiveMessage.Header.create({
        title,
        hasMediaAttachment: false
      }),
      nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
        buttons: nativeButtons,
        messageParamsJson: ''
      })
    });

    const generated = generateWAMessageFromContent(jid, {
      viewOnceMessage: {
        message: {
          messageContextInfo: {
            deviceListMetadata: {},
            deviceListMetadataVersion: 2
          },
          interactiveMessage
        }
      }
    }, {
      userJid: socket.user?.id,
      quoted
    });

    await socket.relayMessage(jid, generated.message, {
      messageId: generated.key.id
    });
    return { method: 'native-flow', message: generated };
  } catch (nativeError) {
    console.warn('[BUTTONS] Native-flow relay failed; trying sendMessage format:', nativeError.message);
  }

  try {
    await socket.sendMessage(jid, {
      text,
      title,
      footer,
      interactiveButtons: nativeButtons
    }, { quoted });
    return { method: 'interactiveButtons' };
  } catch (interactiveError) {
    console.warn('[BUTTONS] interactiveButtons format failed; trying legacy buttons:', interactiveError.message);
  }

  try {
    await socket.sendMessage(jid, {
      text,
      footer,
      buttons: choices.map(button => ({
        buttonId: button.id,
        buttonText: { displayText: button.label },
        type: 1
      }))
    }, { quoted });
    return { method: 'legacy-buttons' };
  } catch (legacyError) {
    console.error('[BUTTONS] All interactive formats failed:', legacyError.message);
    await socket.sendMessage(jid, {
      text: `${text}\n\nButtons are unavailable on this connection. Use the commands shown above.`
    }, { quoted });
    return { method: 'text-fallback' };
  }
}


async function sendListSelection(socket, jid, options = {}) {
  const { text = 'Choose an option:', title = 'RED XMD', listTitle = 'Browse Categories',
    footer = '© RedDragon DFS', sections = [], quoted } = options;
  const validSections = sections.map(section => ({
    title: String(section.title || 'Options').slice(0, 24),
    rows: (section.rows || []).filter(row => row && row.id && row.title).slice(0, 10).map(row => ({
      title: String(row.title).slice(0, 24),
      description: row.description ? String(row.description).slice(0, 72) : undefined,
      id: String(row.id)
    }))
  })).filter(section => section.rows.length).slice(0, 10);
  if (!validSections.length) {
    await socket.sendMessage(jid, { text }, { quoted });
    return { method: 'text' };
  }
  try {
    if (!generateWAMessageFromContent || !proto?.Message?.InteractiveMessage) {
      throw new Error('This Baileys build does not expose native interactive message helpers.');
    }
    const buttonParamsJson = JSON.stringify({
      title: String(listTitle).slice(0, 24),
      sections: validSections
    });
    const interactiveMessage = proto.Message.InteractiveMessage.create({
      body: proto.Message.InteractiveMessage.Body.create({ text }),
      footer: proto.Message.InteractiveMessage.Footer.create({ text: footer }),
      header: proto.Message.InteractiveMessage.Header.create({
        title: String(title).slice(0, 60), hasMediaAttachment: false
      }),
      nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
        buttons: [{ name: 'single_select', buttonParamsJson }],
        messageParamsJson: ''
      })
    });
    const generated = generateWAMessageFromContent(jid, {
      viewOnceMessage: { message: {
        messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 },
        interactiveMessage
      }}
    }, { userJid: socket.user?.id, quoted });
    await socket.relayMessage(jid, generated.message, { messageId: generated.key.id });
    return { method: 'native-flow-list', message: generated };
  } catch (error) {
    console.warn('[LIST MENU] Native list failed; sending a readable text fallback:', error.message);
    const lines = validSections.flatMap(section => [
      '', section.title,
      ...section.rows.map(row => `• ${row.title}${row.description ? ` | ${row.description}` : ''} [${row.id}]`)
    ]);
    await socket.sendMessage(jid, {
      text: `${text}\n\n${lines.join('\n')}\n\nInteractive selection is unavailable on this connection. Copy a command ID to continue.`
    }, { quoted });
    return { method: 'text-fallback', error };
  }
}

module.exports = { sendQuickReplyButtons, sendListSelection };
