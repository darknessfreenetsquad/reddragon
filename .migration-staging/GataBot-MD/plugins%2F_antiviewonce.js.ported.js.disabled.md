# Quarantined: `_antiviewonce.js`

- **Source:** `GataNina-Li/GataBot-MD/plugins/_antiviewonce.js`
- **Purpose:** Automatically intercept view-once image, video, or audio messages in chats where the legacy `antiver` flag is enabled, download their media, and repost it to the chat.
- **Disposition:** Not ported as executable code. The source implements a silent `before` message hook, not the target loader's required `{ commands: string[], async run(ctx) }` plugin. More importantly, automatically copying another sender's view-once media bypasses the sender's privacy expectation. Do not enable this behavior.
- **Existing overlap:** This project already supports explicit, user-triggered view-once retrieval through `plugins/view-once.js` (`vv`, `vv2`, `viewonce`, `vo`, `once`, `rvo`). Its automatic archive path is limited to view-once messages sent by the bot owner. The source has no command aliases of its own; it overlaps the existing view-once media-handling family.
- **Legacy dependencies and assumptions:** `@whiskeysockets/baileys` media download API, `db.data.chats[m.chat].antiver` and `isBanned`, `lenguajeGB.smsAntiView1/2()`, and legacy `this.sendFile`. The source is ESM-style and references globals not provided by the target command context.
- **Safe alternative:** Keep using the existing explicit `.vv` flow only when the sender has agreed. Any future automatic handling should be limited to the bot owner's own messages, consistent with the existing privacy-limited implementation.
