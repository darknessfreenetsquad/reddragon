# Blocked: chat unban command

- **Source:** `GataNina-Li/GataBot-MD/plugins/propietario(a)-unbanchat.js` (`plugins/propietario(a)-unbanchat.js`)
- **Purpose:** Clear the current chat's legacy `isBanned` flag and announce that the bot is available again.
- **Reason not ported:** The source writes to `global.db.data.chats[m.chat].isBanned` and replies through the legacy `m.reply` API and `eg` global. REDDRAGON has no compatible chat-scoped ban registry, persistence helper, or enforcement path. A user-scoped config value would not preserve the source's chat-wide behavior, and merely reporting an unban without restoring bot availability would be misleading. No runnable code was staged.
- **Alias:** `unbanchat` (source regex: `/^unbanchat$/i`). No collision was found among active target plugin aliases.
- **Duplicate group:** `chat-ban-management`; this is the inverse operation of the separately staged `banchat` command and relates to banned-chat listing. The target still lacks compatible backing storage.
- **Dependencies:** `global.db.data.chats`, legacy `m.chat` / `m.reply` context, and the `eg` global; no package dependency identified.
- **Access and impact:** The source marks the command as owner-only. Any future implementation must remain owner-gated (or explicitly authorized admin-gated) and use a supported chat-scoped store paired with enforcement. Risk is medium: it changes whether the bot is available in a chat.
- **Safety:** No remote execution, credential/session access, mass messaging, or destructive data/session wipe was found. Keep this note disabled; do not activate it as a plugin.
