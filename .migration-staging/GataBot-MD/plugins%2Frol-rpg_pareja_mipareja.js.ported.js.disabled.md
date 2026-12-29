# Port blocked: `rol-rpg_pareja_mipareja.js`

The source implements relationship-status lookup using `global.db.data.users[...].pasangan`. The target project has no compatible per-WhatsApp-user profile store or relationship API. Its available configuration helpers are scoped to the bot session, so using them would persist relationship data in the wrong scope and could report incorrect partner status. No runnable plugin was staged.

To port this feature, provide a durable user-scoped relationship store (including a compatible proposal/acceptance workflow) and its accessors in the plugin context. Source aliases are `sinceridad`, `mipareja`, `miamor`, `minovio`, `minovia`, and `mylove`; none currently collide with loaded plugin aliases. No package dependencies are needed by the source beyond its unavailable global database and legacy Baileys methods.
