# Disabled: banned-chat listing plugin

- **Source:** `GataNina-Li/GataBot-MD/plugins/lista-chats_baneados.js`
- **Purpose:** List chats whose legacy database records have `isBanned` set.
- **Reason not ported:** The source reads `global.db.data.chats` and uses the legacy connection API (`conn.getName`, `conn.reply`, and `conn.parseMention`). The target has no equivalent chat-ban registry: its local store and SQL schema contain no banned-chat collection or `isBanned` field. Porting without that state would show false/empty results or require inventing a new persistence feature outside this migration's scope.
- **Suggested aliases if compatible ban storage is added later:** `bannedchats`, `listbannedchats` (no collision found among current target plugin aliases).
- **Access note:** The listing exposes chat JIDs and should be restricted to the bot owner or authorized admins if implemented.
- **Safety:** No moderation, messaging, remote execution, credential access, or destructive behavior was found in the fetched source.