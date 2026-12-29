# Quarantined: `plugins/_expired.js`

**Purpose:** The legacy `before(m, conn)` hook checks each group message against `global.db.data.chats[m.chat].expired`. Once expired, it tells the group the bot is leaving, calls the legacy `groupLeave` API, and clears the expiry value.

**Why it is not runnable here:** REDDRAGON's plugin loader accepts command plugins (`{ commands, async run(ctx) }`) and does not invoke message-level `before` hooks. The target context and storage do not provide the legacy `global.db.data.chats` record. Turning this into a manually invoked command would not preserve the source behavior and would leave the automatic expiration policy unenforced.

**Risk / review:** High-impact group action: the bot automatically leaves a group when the stored expiry is reached. The source has no explicit owner/admin confirmation gate; the expiry record alone triggers departure. Do not activate until a compatible, documented expiry store and message hook are intentionally implemented and the departure policy is reviewed.

**Aliases:** None; this source defines a hook, not command aliases.

This note is staging-only. No active plugin, library, or package manifest was changed.