# Quarantined plugin: `plugins/rpg-minar.diamantes.js`

**Status:** Quarantined; not runnable or activated.

This source implements a 15-minute mining reward command. It grants randomized limits and, when matching player fields exist, randomized `kyubi`, `diamond`, and `tiketcoin` rewards; premium users receive larger rewards. It reads and mutates `global.db.data.users`, including `premium`, `lastdiamantes`, and balances, and relies on legacy helpers/globals such as `pickRandom`, `msToTime`, `global.rpgshop`, `global.rpgshopp`, and `wm`.

The target project has no compatible player-profile/economy persistence interface or those RPG fields/helpers. Porting this as a runnable command would require inventing persistence and balance semantics, so no active plugin was created. The source aliases are `minar3`, `miming3`, `mine3`, `minardiamantes`, `minargemas`, and `minardiamante`; no matching local aliases were found during inspection. No high-impact admin behavior or unsafe hidden behavior was present in the inspected source.
