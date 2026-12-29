# Quarantined: `plugins/rpg-botdel_temporal.js`

**Source:** `GataNina-Li/GataBot-MD` (`master`), exact file `plugins/rpg-botdel_temporal.js`.

**Purpose:** Owner-only command intended to clear a temporary bot-expiration timestamp for a WhatsApp group. Its aliases are `delbot`, `delbottemporal`, and `delbotemporal`.

No runnable port is staged. The implementation writes `global.db.data.chats[who].expired = false`, but this project has no compatible verified per-chat expiration store or expiry worker. Its target selection is also unsafe to translate literally: a group defaults to its own JID, while private-chat use may leave `who` undefined. Both sides of the source's timestamp condition perform the same clear operation, so the condition does not change the outcome. The legacy `conn.sendButton` response and `wm` global are also absent from the target context.

A future implementation must define and validate persistent group-expiry semantics before changing state. Keep it owner-only; clearing an expiry can allow a bot account to remain in a group beyond its intended temporary period. Do not substitute transient timers or invent new configuration fields. This belongs to the temporary-bot/expiration family, alongside the separately staged `rpg-bot_temporal.js` and `_expired.js` sources; no active command-alias collision was found in the target plugins.