# Quarantined plugin: `_antilink.js`

**Source:** `plugins/_antilink.js` in `GataNina-Li/GataBot-MD` (the single public source file specified for this migration).

## Purpose
The source is a group-message anti-link hook. When `chat.antiLink` is enabled, it recognizes WhatsApp group invite links, channel links, and `5chat-whatzapp.vercel.app`; it exempts the current group’s own invite link, warns in the group, deletes the matching message, and removes its sender. It skips messages from group admins, the bot, and owners, and requires the bot to be a group admin.

## Why this is not runnable in REDDRAGON
The source exports an ES-module `handler.before` hook and expects legacy middleware arguments, `global.db.data.chats`, and the `mid` message strings. REDDRAGON requires a CommonJS plugin exporting `{ commands: string[], async run(ctx) }`. A command invocation cannot enforce links on incoming messages. Staging a command-shaped imitation would therefore misrepresent the source behavior; adding a message listener or changing active protection infrastructure is outside this staging-only migration.

## Duplicate and alias guidance
This belongs to the **antilink** family, already implemented by `plugins/protection.js` with configurable link deletion/warning and optional auto-kick. The source itself declares no command aliases. If a distinct user-invoked settings command is later approved, use the non-colliding candidate **`antilink3`** after checking current registrations; do not register `antilink`. That alias alone would not replace the incoming-message enforcement hook.

## Dependencies and risk
The source depends on the legacy `global.db.data.chats` and `mid` globals plus Baileys group invite, message-send/delete, and participant-removal methods. **High impact:** it automatically deletes messages and removes ordinary participants. Although it checks bot-admin status and exempts admins/owners, any future implementation must require verified group-admin/owner authorization for configuration, verify the bot's current admin status before moderation, and clearly document an explicit opt-in to removal. No executable code was staged; this file is documentation only.
