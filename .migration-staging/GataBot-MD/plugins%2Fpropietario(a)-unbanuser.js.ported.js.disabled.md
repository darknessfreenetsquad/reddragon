# Blocked: user unban command

- **Source:** `GataNina-Li/GataBot-MD/plugins/propietario(a)-unbanuser.js` (`plugins/propietario(a)-unbanuser.js`)
- **Purpose:** Clear the selected user's legacy bot-ban flag so that user can use the bot again.
- **Reason not ported:** The source writes `global.db.data.users[who].banned = false`. REDDRAGON has no compatible user-ban registry, persistence helper, or enforcement path. The supplied context and target plugin search show no supported user-scoped ban storage. Adding an unrelated config value or sending a success reply without restoring access would not preserve the feature.
- **Alias:** `unbanuser` (source regex: `/^unbanuser$/i`). No collision was found among active target plugin aliases.
- **Duplicate group:** None identified. The separately staged `unbanchat` operation changes chat availability, not an individual user's ban state, so it is related moderation functionality rather than a duplicate.
- **Dependencies:** Legacy `global.db.data.users` store and source context fields `m.isGroup`, `m.mentionedJid`, `m.chat`, `usedPrefix`, `command`, and `m.reply`/`conn.reply`; no package dependency identified.
- **Access and impact:** The source marks this command owner-only. Any future implementation must remain owner-gated (or explicitly authorized admin-gated) and use a supported user-scoped store integrated with the bot's enforcement path. This is a moderation/admin operation with medium risk because it restores bot access for a user.
- **Safety:** No arbitrary remote code execution, credential/session exfiltration, mass messaging, or destructive session/data wipe was found. Keep this note disabled; do not activate it as a plugin.
