# Blocked plugin: `_autoresponder.js`

**Source:** `plugins/_autoresponder.js` in `GataNina-Li/GataBot-MD` (the exact public source specified for this migration).

## Purpose
A passive incoming-message hook that, when chat autoresponses are enabled and a registered user mentions the bot, generates an AI reply. It skips prefixed messages, bot-like messages, selected game/menu terms, messages sent by the bot, and unregistered users. Its English-translated prompt directs the AI to act as a humorous, useful Spanish-first assistant and promotes the source bot's support, social, and hosting links.

## Why it is blocked
The source exports an ES-module `before(m, { conn })` hook, while REDDRAGON's loader accepts only CommonJS `{ commands: string[], async run(ctx) }` plugins. Making it a command would not preserve automatic mention handling; adding a message hook is outside this staging-only migration. The hook also expects legacy `global.db.data.users/chats`, `opts.prefix`, message helpers, and legacy `conn` behavior. It forwards each eligible message text and sender display name to third-party AI endpoints (`api.ryzendesu.vip` and `luminai.my.id`), which is an outbound privacy consideration. No runnable code was staged. The Gemini branch is unreachable as written because it tests `result` before assigning it.

## Aliases, dependencies, and risk
The source declares no command aliases, and this is not part of an identifiable command-alias family. Source dependencies include `axios`, an imported but unused `../lib/sticker.js`, native `fetch`, the legacy database globals, and the two remote AI services. It has no moderation/admin action; risk is **medium** because private message text and usernames are sent to external services and target integration would require new passive-message infrastructure.
