# Disabled migration note: RPG robbery

- **Source:** `plugins/rpg-rob.js` (the exact public source specified for this migration)
- **Status:** Blocked from runnable porting.
- **Purpose:** In a group, let a user steal a random amount of experience points (up to 3,000) from a mentioned or replied-to player, with a two-hour per-user cooldown. The source also adjusts both users' money balances by the stolen amount.
- **Aliases in source:** `robar`, `rob`.

The source depends on `global.db.data.users` fields (`exp`, `money`, and `lastrob`) and legacy message/runtime helpers. The target project has no compatible RPG balance/cooldown store exposed to plugins. Creating balances inside user configuration or inventing a separate transient store would change the feature's persistence and economy semantics, so no runnable code was staged. Port only after a shared, durable RPG economy API and its balance rules are defined. No duplicate robbery alias was found in the inspected target plugins.

This is a game-economy mutation, not an administrative action. If later implemented, enforce group-only use and validate the target and both balances before atomically changing XP/currency and recording the cooldown.