# Quarantined: temporary bot group-join plugin

Source: `plugins/rpg-bot_temporal.js` in GataNina-Li/GataBot-MD.

This plugin invites the bot into a WhatsApp group using an invite code, charges the caller's join tokens, records a temporary group expiry, and later relies on the bot leaving when that expiry is reached. It also sends a message mentioning every group participant.

No runnable port was staged. The source depends on legacy globals and data structures (`global.db`, user `joincount`, `delay`, `fkontak`, localization helpers, and legacy reply/button APIs) that are not part of the target plugin context. The target context does not expose a verified persistent group-expiry store or expiry worker, so a port cannot reliably preserve the defining automatic-leave behavior. Replacing it with an in-memory timer would be unreliable across restarts. The all-participant mention was omitted as disruptive behavior and would require explicit redesign even in a future port.

For any future implementation, require bot-owner authorization before accepting an external group invite, use only verified persistent expiry and token APIs, validate the invite URL, handle join failures, and do not mention all participants. Keep this file disabled until those requirements and the intended token policy are confirmed.