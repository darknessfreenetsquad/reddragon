# Quarantined: RPG Payout (`pgg`)

This upstream plugin grants randomized RPG currency and inventory rewards, with a five-day cooldown and a premium reward tier. It has **not** been ported or activated.

Quarantine reason: the target project has no verified RPG user-store or reward schema, while the source mutates `global.db.data.users` directly. It also depends on legacy `sendButton` APIs and undefined bot-specific globals for branding, group links, images, and RPG item labels. Adapting these without a compatible persistence and messaging contract would risk corrupting or inventing player balances.

The source additionally hard-codes eight sender phone numbers as the payout allowlist. Any future implementation must replace this with an explicit owner-controlled authorization mechanism, preserve a validated cooldown, and review economy inflation risk before enabling balance or inventory changes. No sender numbers, rewards, or unsafe behavior are reproduced here.

Command alias: `pgg`. No matching command alias or RPG economy plugin was found in the target plugins. Dependencies visible in the source: Baileys-like messaging (`sendButton`, incompatible with the target loader), `node-fetch`, `global.db.data.users`, `global.rpgshop.emoticon`, and additional undefined legacy globals.
