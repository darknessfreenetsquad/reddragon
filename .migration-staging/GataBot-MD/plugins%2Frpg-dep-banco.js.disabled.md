# Quarantined plugin: `plugins/rpg-dep-banco.js`

**Status:** Quarantined; no runnable plugin was staged or activated.

**Purpose:** Let the invoking user move RPG diamonds between their wallet (`limit`) and bank (`banco`), including an `--all` option.

**Source aliases:** `dep`, `depositar`, `retirar`, `toremove`.

The inspected source reads and mutates `global.db.data.users[m.sender].limit` and `.banco`. The target project does not expose that legacy global or any compatible RPG economy ledger in its plugin context or database schema. Creating a new persistence model here would invent balance semantics and is outside this source-only port, so there is no safe compatible implementation yet.

The aliases are free in the active plugin loader; no numbered alias is needed. This belongs to the related RPG economy family alongside staged balance/wallet features, but has no direct alias collision. If the target gains an authoritative user ledger, adapt with validation for positive safe-integer amounts and initialized balances before enabling transfers. No active files or package metadata were changed.
