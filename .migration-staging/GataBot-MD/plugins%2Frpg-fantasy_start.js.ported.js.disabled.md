# Quarantined: RPG Fantasy start plugin

Source: `GataNina-Li/GataBot-MD/plugins/rpg-fantasy_start.js` (inspected in full).

This plugin displays a random character card, then relies on a message-wide `handler.before` hook to accept emoji ratings and replies such as `c`, `🛒`, or `🐱` as purchases. RedDragon's loader supports only `{ commands, async run(ctx) }`; it has no reply-processing hook. The source also debits `global.db.data.users[m.sender].money`, while the target command context provides no compatible wallet/account mutation helper. Recasting this as a command would break the interactive flow, and inventing a wallet or reply listener here would be unsafe.

The original also depends on GataBot-only globals/helpers (`rpgshop`, `accountsgb`, `gataMenu`, `listaAvisos`, `global.db`), uses process-relative synchronous writes to `fantasy.json`, and stores pending character state in shared module globals. Do not activate this plugin until the target provides an approved RPG wallet API, durable storage conventions, and a supported per-message reply handler; then rework state per chat/message and guard purchase updates against races.

Source aliases: `fantasy`, `fy`, `rw`, `roll`. No exact alias collision was found in the inspected active plugins or staged fantasy plugins. It belongs to the existing RPG Fantasy feature family (catalog, guide, info, and list plugins are already staged), but this file's browse/buy/rating entry point is not safely represented by those commands. No runnable code was staged.