# Quarantined: `plugins/rpg-halloween.js`

This source implements a timed Halloween RPG reward claim. It cannot be safely ported as a runnable plugin yet: the target provides no compatible per-user RPG inventory, premium-status store, reward update API, or cooldown persistence. Inventing a separate reward ledger would not update the bot's actual RPG economy and could misrepresent the feature as working. The legacy source also depends on undefined globals, remote thumbnail fetching, and an obsolete button API; those were not carried forward.

To port this feature, first provide the target RPG user-data schema and a serialized/persistent update interface, including the premium entitlement and `halloween` cooldown fields. Then the command can grant the listed XP/items with the source's five-hour cooldown and render a normal REDDRAGON text response.

Command alias found in source: `halloween`. Local plugin search found no existing Halloween/reward command collision. No runnable plugin was staged.
