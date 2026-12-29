# Quarantined plugin: `plugins/rpg-minar.js`

**Status:** Not ported; staging-only quarantine.

The source implements a per-player mining reward command. On a ten-minute cooldown it modifies a player's persistent XP, string, coal, gold, and last-mining timestamp; premium players receive larger rewards. Its active implementation reads and writes `global.db.data.users` and uses the source bot's `conn.reply` interface.

This target's plugin context has no per-player RPG state store. Its `getUserConfig`/`setUserConfig` helpers load and replace configuration for the whole bot session, not a sender-specific profile. Storing player balances and cooldowns there would conflate gameplay state with shared bot settings and can cause incorrect state or lost updates. Therefore a runnable port would be unsafe/inaccurate without a proper persistent per-sender RPG data layer. No active files were changed.

**Source aliases:** `minar`, `miming`, `mine`, `minarxp`, `minarexp`, `minarexperiencia`.

**Collision check:** No matching mining aliases were found in the target's active `plugins/` or `lib/` sources during this inspection. The source also contains commented buttons for `.minar2` and `.minar3`, but they are not registered aliases.

**Dependencies in source:** `global.db.data.users` with player fields `premium`, `exp`, `string`, `coal`, `emas`, and `lastmiming`; source runtime globals/helpers including `pickRandom`, `fkontak`, and `conn.reply`. The target has no compatible per-player RPG persistence API. The source's active visible response is Spanish; it has not been translated into runnable code because the plugin is quarantined.

**Risk:** Medium. This is not an admin/moderation feature and contains no detected remote execution, mass messaging, credential/session exfiltration, or destructive wipe behavior. It does modify persistent player progression and cooldown state, which requires correct per-player persistence and concurrency handling before activation.
