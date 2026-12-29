# Quarantined plugin: `_anti-internacional.js`

**Status:** Quarantined; not runnable.

The inspected source is entirely inside a block comment, so it is inactive as provided. If uncommented, it would inspect incoming group participants against configured or hard-coded international dialing prefixes, send a warning, delete the triggering message, and remove the participant from the group. It depends on source-specific state and helpers (`global.db.data.chats`, `chat.antifake`, `chat.sCondition`, `mid.mAdvertencia`, `mid.mFake`) and a `before` message hook.

This behavior cannot be faithfully represented by the target's required `{ commands: string[], async run(ctx) }` command interface: a command is not an automatic per-message hook. It also performs high-impact moderation (message deletion and member removal). Do not activate or translate this into a command without an explicit design for a proper message hook, validated configuration, and owner/admin authorization. Any future implementation must additionally require bot-admin privileges and clearly document prefix matching and removal behavior.

No command aliases are present in the source. Suggested distinct family name if a future implementation is explicitly approved: `antiinternacional3` (check for collisions before use). The project was not scanned for duplicates because the inspection was limited to the specified source file.