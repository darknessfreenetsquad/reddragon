# Plugin migration quarantined

**Source:** `plugins/rol-rpg_pareja_romper.js` (GataBot-MD)

This plugin breaks a user's stored relationship and clears both partners' relationship fields, with aliases `cortar`, `romper`, `finish`, and `terminar`. Its behavior depends on `global.db.data.users[...].pasangan`, which this target does not expose. REDDRAGON provides session-level `getUserConfig`/`setUserConfig`, not shared per-user relationship storage; using that as a substitute would not reliably find or update both partners and could produce incorrect one-sided state changes. No runnable port was staged. Revisit only after a suitable shared user-data model and update semantics are implemented. The aliases do not currently collide with active plugin aliases.