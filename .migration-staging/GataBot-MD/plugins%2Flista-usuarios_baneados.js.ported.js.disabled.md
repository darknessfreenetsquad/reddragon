# Quarantined: banned-user list plugin

- **Source:** `GataNina-Li/GataBot-MD/plugins/lista-usuarios_baneados.js`
- **Purpose:** Display the number and names of users marked as banned in the bot's user database.
- **Source aliases:** `listabanuser`, `listausuarios`, `listbanuser`, `listabaneados`, `listban` (case-insensitive).
- **Why not ported:** The source reads `global.db.data.users` and depends on legacy `conn.getName`, `conn.reply`, and `conn.parseMention` methods. The target context and project do not expose an equivalent all-users/banned-users registry; its per-user config getter is for the current account and cannot safely supply this list. Porting against that helper would fabricate or misrepresent results.
- **Suggested target aliases if a compatible registry is added later:** `bannedusers`, `listbannedusers` (no matching user-ban-list plugin/alias was found in the target's active plugins or existing migration staging; the separate banned-chat listing is a distinct feature).
- **Access note:** The source reveals banned account names and, for the owner, full JIDs. If implemented later, restrict the listing to the owner or authorized admins and avoid exposing full JIDs unnecessarily.
- **Safety:** This is read-only display behavior; no mass messaging, remote code execution, credential/session access, or destructive operation was found in the fetched source.
