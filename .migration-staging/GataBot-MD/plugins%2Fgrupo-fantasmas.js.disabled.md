# Quarantined plugin: `plugins/grupo-fantasmas.js`

Source: https://raw.githubusercontent.com/GataNina-Li/GataBot-MD/master/plugins/grupo-fantasmas.js

Commands found: `fantasmas`, `kickfantasmas`.

This plugin reports members considered inactive and can remove members. It cannot be safely ported as runnable code with the target context: REDDRAGON exposes group metadata but no compatible per-member/per-group activity counter or whitelist data, so it cannot reliably identify inactive members. In addition, the source computes a ghost-member list but its removal loop instead acts on users explicitly mentioned in the command message; those targets are not restricted to that computed list. Re-enabling that behavior could remove unrelated group members.

Do not activate this file. A future port requires a documented activity-tracking source and a reviewed removal flow that limits targets to verified inactive members, caps removals, protects admins and the bot, and requires owner/group-admin plus bot-admin authorization. Keep the report read-only unless those prerequisites are met.
