# Quarantined plugin: global broadcast

- **Source:** `plugins/propietario(a)-broadcast_totales.js` in `GataNina-Li/GataBot-MD`
- **Status:** Quarantined; this note intentionally replaces a runnable port.
- **Purpose:** Owner-triggered broadcast of supplied or quoted text to every participating group and every stored WhatsApp private-chat user.
- **Observed command names:** `comunicar`, `comunicado`, `broadcastall`, `bc` (also advertises `broadcast` and `bc` in help metadata).
- **Risk:** High-impact mass messaging. The source sends to all groups and private chats, schedules group sends across the full group list, and iterates private chats with a nominal 500,000-send limit. This can produce an extremely large, unsolicited blast. It is quarantined instead of being adapted into runnable code.
- **Gate note:** The source marks the handler owner-only. Any future reviewed implementation must enforce an explicit owner/admin gate and impose strict recipient limits, confirmation, and throttling; this staging does not implement or enable that behavior.
- **Source dependency observations:** Legacy globals `lenguajeGB` and `global.db.data.users`; legacy connection methods `groupFetchAllParticipating`, `decodeJid`, `reply`, and quoted-message access. The imported `crypto.randomBytes` and several helper declarations are unused.
- **Duplicate check:** No matching broadcast/comunication plugin filenames were found in the local `plugins` directory during staging; no local duplicate group was identified.

No active plugin, library, or package manifest was modified.
