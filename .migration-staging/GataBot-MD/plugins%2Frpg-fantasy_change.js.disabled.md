# Quarantined plugin: `rpg-fantasy_change.js`

**Status:** Disabled; do not load or activate.

**Source:** `plugins/rpg-fantasy_change.js` from `https://raw.githubusercontent.com/GataNina-Li/GataBot-MD/master/plugins/rpg-fantasy_change.js`.

**Purpose:** Lets a user exchange owned fantasy/RPG characters for premium time based on character rarity, with an option to exchange all owned characters of the selected rarity.

**Why it is quarantined:** This is an economy- and account-mutating feature: it permanently removes character records, adjusts purchase counts, and grants premium time. The source assumes a separate `./fantasy.json` data file plus `global.db.data.users[m.sender]` with a particular premium-account schema. Neither persistence interface is present in the supplied target plugin context, so a runnable adaptation could consume assets without safely or correctly applying the corresponding premium credit. The source also has broken confirmation-handler scoping (it references command-local variables from `handler.before`) and relies on undefined presentation globals (`accountsgb`, `gataMenu`, `gataImg`, `fkontak`). It fetches its character catalog from a remote URL. These issues need an explicitly supported storage/transaction interface and a reviewed confirmation flow before porting.

**Source aliases:** `fantasychange`, `fychange`, `fantasycambiar`, `fycambiar`. Existing target-plugin collisions were not checked; verify aliases before any future activation. No numbered alias is proposed without evidence of a collision.

No runnable code is included in this note.