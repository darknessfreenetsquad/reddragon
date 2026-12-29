# Quarantined plugin: `_antivirus.js`

- **Source:** `https://raw.githubusercontent.com/GataNina-Li/GataBot-MD/master/plugins/_antivirus.js`
- **Repository path:** `plugins/_antivirus.js`
- **Type:** Global message hook (not a command plugin)
- **Status:** Quarantined; do not activate.

The source checks every message for `messageStubType === 68`. When matched, it calls the legacy `modifyChat(chat, 'clear', { includeStarred: false })` API. This can clear chat history and is a destructive data operation. It does not implement a user-invoked command or provide any command aliases.

This source is intentionally not ported into runnable code. Adapting it to the target loader would not make its destructive action safe, and the requested port must not perform chat-history deletion. No equivalent non-destructive behavior is inferred or substituted.

**Dependencies in source:** legacy Baileys-style `modifyChat` method; no import statements. **Target compatibility:** not adapted. **Risk:** critical due to destructive chat-history clearing. No command duplicate family applies because this is a global hook, not a command.