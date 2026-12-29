# Blocked migration: RPG resource transfer

Source: `GataNina-Li/GataBot-MD/plugins/rpg-transfer.js` (master)

This plugin transfers numeric RPG resources (`limit`, `exp`, `joincount`, `money`, materials, loot tiers, and pets) between users after a 60-second yes/no confirmation. Its aliases are `payxp`, `transfer`, `darxp`, `dar`, `enviar`, and `transferir`.

Not ported: the source reads and mutates `global.db.data.users`. The target plugin context and active runtime do not expose or define a compatible RPG balance store; the target's config helpers are not a user-balance database. Implementing this against an absent or guessed store would make transfers nonfunctional or risk inconsistent balance updates. Do not activate this migration until a supported persistent RPG user store and its transaction/update semantics are provided.

This is a balance-mutating feature (medium risk), not a moderation/admin operation. No active transfer-family alias collision was found during inspection. No runnable plugin was created.