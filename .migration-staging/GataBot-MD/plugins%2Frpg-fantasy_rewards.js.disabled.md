# Quarantined: `plugins/rpg-fantasy_rewards.js`

**Status:** Not ported to runnable code. The source is an automatic `before` message hook, not a command, and depends on legacy `global.db.data.users`, `fantasy.json`, `rpgshop.emoticon`, and global promotional fields. The target plugin contract has no compatible event hook or user-economy persistence API. Replacing it with an on-demand command would change its behavior and could repeatedly grant inventory or currency without a supported, durable claim record.

**Purpose:** Track fantasy-character purchases and likes/dislikes, then grant progressive XP, money, limits, and RPG inventory rewards at configured milestones.

**Aliases:** None are declared; the source exports only a legacy pre-message hook.

**Duplicate family:** None detected among target command plugins; this source defines no command alias.

**Dependencies:** Legacy `fs` / local `fantasy.json`, `global.db.data.users`, `rpgshop.emoticon`, `accountsgb`, `gataMenu`, and the source framework's `conn` / `m.sender` message-hook API. These are not part of the supplied target plugin contract.

**Risk:** Medium — automatically mutates user balances and inventory. No moderation/admin action is performed. Revisit only after the target provides a compatible event lifecycle and transactional, idempotent user-economy storage.
