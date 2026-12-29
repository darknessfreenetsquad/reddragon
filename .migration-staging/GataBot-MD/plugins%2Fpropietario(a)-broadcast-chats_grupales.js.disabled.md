# Quarantined plugin: group-wide broadcast

- **Source:** `plugins/propietario(a)-broadcast-chats_grupales.js`
- **Source URL:** https://raw.githubusercontent.com/GataNina-Li/GataBot-MD/master/plugins/propietario(a)-broadcast-chats_grupales.js
- **Status:** Quarantined; intentionally not ported as runnable code.
- **Purpose:** Sends a supplied or quoted message to every group in which the bot participates, prepending a localized date/time header and mentioning the group's participants.
- **Aliases observed:** `broadcastgroup`, `broadcastgrup`, `broadcastgc`, `bcgroup`, `bcgrup`, `bcgc` (regex accepts `broadcast|bc` followed by `group|grup|gc`).
- **Risk:** High. The implementation schedules a send for every participating group, has no group-count bound or per-group opt-in, and tags all participants. This is unbounded mass messaging, which must not be made runnable in staging.
- **Access control observed:** The source marks the command as owner-only. This is not sufficient to make the unrestricted all-groups broadcast safe. Any future replacement must retain explicit owner gating and should also enforce bounded/consented recipients and suitable rate limits.
- **Compatibility notes:** The source is an ES-module plugin using framework-specific helpers (`lenguajeGB`, `m.reply`, `m.getQuotedObj`, `conn.groupFetchAllParticipating`) and a contact-message quote. These were not adapted because the mass-broadcast behavior is quarantined.

No active plugin, library, or package file was modified.