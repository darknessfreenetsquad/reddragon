'use strict';

const { generateWAMessageFromContent, proto } = require('@whiskeysockets/baileys');

module.exports = {
  // Keep the original command name for compatibility with existing callers.
  commands: ['mboton'],

  async run(ctx) {
    const { socket, from, footer } = ctx;

    const message = generateWAMessageFromContent(
      from,
      {
        viewOnceMessage: {
          message: {
            messageContextInfo: {
              deviceListMetadata: {},
              deviceListMetadataVersion: 2,
            },
            interactiveMessage: proto.Message.InteractiveMessage.create({
              body: proto.Message.InteractiveMessage.Body.create({
                text: 'Interactive message test',
              }),
              footer: proto.Message.InteractiveMessage.Footer.create({
                text: footer || 'REDDRAGON',
              }),
              header: proto.Message.InteractiveMessage.Header.create({
                title: 'Interactive test',
                subtitle: 'Button types',
                hasMediaAttachment: false,
              }),
              nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
                buttons: [
                  {
                    name: 'single_select',
                    buttonParamsJson: JSON.stringify({
                      title: 'Choose an option',
                      sections: [
                        {
                          title: 'Test options',
                          highlight_label: 'Example',
                          rows: [
                            {
                              header: 'Option one',
                              title: 'First option',
                              description: 'First test selection',
                              id: 'option_one',
                            },
                            {
                              header: 'Option two',
                              title: 'Second option',
                              description: 'Second test selection',
                              id: 'option_two',
                            },
                          ],
                        },
                      ],
                    }),
                  },
                  {
                    name: 'quick_reply',
                    buttonParamsJson: JSON.stringify({
                      display_text: 'Quick reply',
                      id: 'quick_reply_test',
                    }),
                  },
                  {
                    name: 'cta_url',
                    buttonParamsJson: JSON.stringify({
                      display_text: 'Open example link',
                      url: 'https://example.com',
                      merchant_url: 'https://example.com',
                    }),
                  },
                  {
                    name: 'cta_call',
                    buttonParamsJson: JSON.stringify({
                      display_text: 'Call action test',
                      id: 'call_test',
                    }),
                  },
                  {
                    name: 'cta_copy',
                    buttonParamsJson: JSON.stringify({
                      display_text: 'Copy test value',
                      id: 'copy_test',
                      copy_code: 'TEST-CODE',
                    }),
                  },
                  {
                    name: 'cta_reminder',
                    buttonParamsJson: JSON.stringify({
                      display_text: 'Reminder action test',
                      id: 'reminder_test',
                    }),
                  },
                  {
                    name: 'cta_cancel_reminder',
                    buttonParamsJson: JSON.stringify({
                      display_text: 'Cancel reminder action test',
                      id: 'cancel_reminder_test',
                    }),
                  },
                  {
                    name: 'address_message',
                    buttonParamsJson: JSON.stringify({
                      display_text: 'Address action test',
                      id: 'address_test',
                    }),
                  },
                  {
                    name: 'send_location',
                    buttonParamsJson: '',
                  },
                ],
              }),
            }),
          },
        },
      },
      {},
    );

    await socket.relayMessage(message.key.remoteJid, message.message, {
      messageId: message.key.id,
    });
  },
};
