# Quarantined plugin: `plugins/fun-suitpvp.js`

**Status:** Quarantined; do not activate.

**Purpose:** This file is a passive message hook for a two-player rock-paper-scissors PvP game. It waits for a challenged player to accept or decline, collects each player's move in private chat, reports the result in the originating group, and adjusts player XP.

**Why it is not ported:** The source exports a legacy `handler.before` hook, not the required CommonJS `{ commands: string[], async run(ctx) }` plugin. It does not declare a command or create/start a match; it only processes matches initialized elsewhere. The target context described for this migration does not provide the cross-message `suit` room registry, XP database, persistent user records, or passive message-hook lifecycle needed to run it faithfully. Turning this file into a standalone command would invent missing match-creation behavior and leave state handling incomplete.

**Legacy dependencies and incompatibilities:** `db.data.users`, `this.suit`, `this.sendMessage`, `this.reply`, `this.parseMention`, `conn.user.jid`, `fkontak`, `lenguajeGB`, and implicit message fields/helpers (`m.sender`, `m.chat`, `m.text`, `m.isGroup`, `m.reply`). It also uses a legacy ES-module default export and an old multi-argument messaging pattern. The declared `pp` image URL is unused.

**Behavior/risk notes:** Resolving matches changes persisted XP: winners receive XP and losers lose XP. Match timeout paths also alter XP for a no-show. Any eventual port should validate that room participants and user records still exist, bound and clean up timers, prevent duplicate resolution, and ensure XP updates are safe. There are no moderation/admin actions or hidden remote-code, credential-exfiltration, mass-messaging, or wipe behaviors in the inspected source.

**Aliases:** None declared; this source is not a command.

**Porting prerequisite:** Provide or design an explicit shared match-state service and message-hook integration, plus the target's XP persistence API and compatible Baileys private-message/group-reply helpers. Keep this note quarantined until those interfaces and the match-creation command are available.
