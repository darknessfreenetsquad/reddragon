# Quarantined plugin: `grupo-condicion_user.js`

**Source:** `plugins/grupo-condicion_user.js` in `GataNina-Li/GataBot-MD` (the exact public source inspected).

**Purpose:** The file attempts to configure group-specific rules keyed by phone number, country dialing prefix, tag, or replied-to participant. The described actions include removing a participant, deleting their messages, or preventing them from using the bot; an adult-command restriction is marked unavailable.

**Why it is quarantined:** The complete source is inside a block comment and is inactive as delivered. If uncommented, it reads and writes legacy `global.db.data.chats[m.chat].sCondition` state, but the target has no `sCondition` enforcement consumer or compatible group-scoped configuration helper. Its JSON shape is inconsistent: the created value is an object, while later code indexes `parsedData[0]`. Porting it as runnable code would either be inert or risk misleading administrators about moderation policies that are not actually enforced. Its prefix action can also affect many participants, and the advertised rules include high-impact removal/deletion.

**Commands found in source:** `newcondicion`, `newprefijo`. No matching aliases were found in the target's active command registry or inspected staged group plugins. These commands are not part of a numbered `antilink` family; no duplicate family identified.

**Source dependencies/state:** `country-phone-prefix`, `emoji-country-flags`, and the legacy `global.db.data.chats` schema. Do not activate without a reviewed group-scoped storage design, a separately verified enforcement hook, and explicit permission/protected-participant checks for any automated removal or deletion.