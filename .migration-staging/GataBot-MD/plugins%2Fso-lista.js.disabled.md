# Quarantined source: `plugins/so-lista.js`

**Status:** Quarantined; no runnable plugin was staged.

The source is an always-on `handler.all` message hook, not a command plugin. It expects legacy global database objects (`global.db` / `db`), mutates each sender's money and experience on every incoming message, reads a per-chat `audios` flag, and automatically sends a matching audio clip from remote URLs. Those behaviors do not map faithfully to the target loader contract `{ commands: string[], async run(ctx) }`. Turning it into an explicit command would materially change its trigger semantics; recreating the hook would add unsolicited audio playback and retain legacy reward/database side effects.

A safe future adaptation would require explicit product approval for the intended soundboard interaction and a target-supported event-hook contract. It should use an explicit user-invoked command, omit legacy reward mutations, restrict playback to an approved audio catalog, and avoid automatic playback in groups. This note contains no executable code and does not activate or modify any plugin.
