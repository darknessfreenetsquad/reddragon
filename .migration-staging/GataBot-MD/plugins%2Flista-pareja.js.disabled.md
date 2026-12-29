# Quarantined plugin: `plugins/lista-pareja.js`

- **Source:** `plugins/lista-pareja.js` (https://raw.githubusercontent.com/GataNina-Li/GataBot-MD/master/plugins/lista-pareja.js)
- **Status:** Not ported; do not activate.
- **Purpose:** Lists users with a saved relationship and shows the invoking user's current partner.
- **Detected aliases:** `listaparejas`, `listarelacion`, `listship`, `listpareja`
- **Duplicate review:** No active plugin registers these aliases. The staged `lista-lista` menu mentions `listaparejas` as a menu link only; it is not a duplicate implementation. No numbered alias is suggested.
- **Risk:** Medium. The source emits WhatsApp JIDs for listed users to the chat, potentially disclosing phone identifiers to non-owners.

The inspected source reads relationship data from `global.db.data.users`, resolves display names through legacy `conn.getName`, and replies with legacy connection helpers (`conn.reply` and `conn.parseMention`), plus the global watermark `wm`. REDDRAGON's documented plugin context does not provide a relationship database or a compatible user-store API; its current config helpers do not establish an equivalent data contract. Porting this against unavailable state would either fail at runtime or require inventing persistent storage. The source's fallback behavior also exposes raw JIDs to regular users, so it must not be carried over without an explicit privacy decision.

A safe future port requires a documented relationship-store interface, compatible name resolution, and a privacy policy that avoids exposing phone identifiers except where explicitly authorized. The feature is read-only and does not perform moderation. No active plugin, library, or `package.json` was changed.