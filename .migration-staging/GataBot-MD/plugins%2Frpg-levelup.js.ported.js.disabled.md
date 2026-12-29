# Quarantined source: `plugins/rpg-levelup.js`

**Status:** Not staged as runnable code.

This plugin implements a user-invoked level-up command: it checks whether the caller has enough experience, advances their level, and sends a level-up message (with an image when available). Its aliases are `nivel`, `lvl`, `levelup`, and `level`.

The source cannot be safely adapted to the supplied CommonJS plugin contract using only the provided target context. It expects source-specific global user/database fields and leveling helpers (`global.db.data.users`, `global.multiplier`, `canLevelUp`, and `xpRange`) that are not specified for the target. It also references undeclared `vs` and `gataImg` variables, imports source-only canvas/phone-number modules, and uses the source bot's message and send APIs instead of the target's stated `ctx` contract. Adapting these by guessing would risk incorrect persistence behavior or a broken command. Keep this note in staging until compatible leveling data/helpers and media behavior are explicitly established.

**Dependencies referenced by source:** `../lib/levelling.js` (`canLevelUp`, `xpRange`); `../lib/canvas.js` (`levelup`, currently unused); `awesome-phonenumber` (currently unused); Node.js `fs/promises` and `path` (currently unused).