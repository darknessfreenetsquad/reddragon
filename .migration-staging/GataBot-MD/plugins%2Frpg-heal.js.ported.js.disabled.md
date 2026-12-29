# Quarantined: `plugins/rpg-heal.js`

**Source:** `GataNina-Li/GataBot-MD` (`master`), exact source file `plugins/rpg-heal.js`.

No runnable plugin was staged. The source reads and mutates legacy `global.db.data.users` fields (`health`, `potion`, and `cat`), which are not available in the REDDRAGON plugin context or local store. The already staged adventure command keeps health in a separate module-local in-memory map and does not expose a shared potion inventory. Creating a new isolated RPG record here would not heal the adventure health or consume the adventure inventory, so it would not preserve the feature's intent. The source also relies on legacy button, image, and contact globals that are absent from the target API; those could be replaced with text, but that would not solve the incompatible state model.

Source aliases are `heal` and `curar`; no active target alias collision was found. A safe future port needs a shared RPG player-state API used by both adventure and inventory commands. No active files were modified.