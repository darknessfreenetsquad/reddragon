# Quarantined source: `_autolevelup.js`

**Status:** Quarantined; not runnable.

This source is a passive `before` message hook, not a command module. It automatically changes global user level and role state, awards RPG inventory items at milestones, and sends announcements to a hard-coded global channel (`ch.ch1`) for level/rank changes. It depends on the source bot's global database, role table, multiplier, RPG shop, localization, and presentation assets. The target loader only supports `{ commands, async run(ctx) }`, and its documented context does not provide compatible level-up middleware or the source data schema. Translating it into a command would not preserve automatic leveling safely or reliably.

Do not activate this file or reproduce the cross-chat broadcast behavior. A proper migration requires an explicit target-side leveling event/API and RPG user schema, plus a controlled, opt-in announcement policy. No command aliases are registered by the inspected source.

Source imports: `../lib/levelling.js` (`canLevelUp`, `xpRange`), `../lib/canvas.js` (`levelup`), and `../plugins/_content.js`; the inspected hook also references numerous source-bot globals. `xpRange`, `levelup`, and the content import are unused in the inspected implementation.