# Quarantined plugin: `plugins/rpg-cocinar.js`

**Status:** Quarantined; no runnable plugin was staged.

This source provides RPG cooking commands (`cook`, `masak`) that list recipes and convert ingredients such as chicken, fish, coal, and herbs into cooked items. The target has no compatible shared per-player RPG inventory or established schema for these item balances. Its available configuration helpers are bot-session configuration, not a defined RPG inventory API; inventing a separate store would disconnect cooking from the other RPG features and could misstate player balances.

The original source also reverses its ingredient availability checks: when the player has too few ingredients, it subtracts materials and awards the cooked item. Correcting that bug alone would not solve the missing inventory integration. It also relies on legacy RPG globals and interactive message APIs that are not part of the target plugin context. Revisit after a shared, persistent RPG inventory provider and item schema are established. No active files were modified.
