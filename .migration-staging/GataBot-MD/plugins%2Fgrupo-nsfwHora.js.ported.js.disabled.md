# Quarantined plugin: `grupo-nsfwHora`

**Source:** `plugins/grupo-nsfwHora.js` (the specified public source file)

This group-only command stores an NSFW allowed-time window as `db.data.chats[groupJid].horarioNsfw`. It accepts a start and end time in `HH:MM - HH:MM`, `HH:MM a HH:MM`, or `HH:MM, HH:MM` form, and confirms the saved range. The source marks the command as admin-only.

No runnable port was staged. The target plugin context provides user-scoped configuration helpers but no group-scoped persistent configuration helper or compatible `db.data.chats` store. Writing this value into user configuration would change its scope and would not preserve the source behavior. This schedule appears intended to be consumed by NSFW features; do not enable it until a group-scoped persistence contract and compatible consumer are present. A safe eventual port should validate that both times are real clock values (00:00–23:59), require a group admin or bot owner, and use the target’s group-scoped storage API.

**Declared commands (case-insensitive):** `sethorario`, `nwfshorario`, `hornyHorario` (normalized alias: `hornyhorario`). No matching active command aliases were found in the target plugins. This setting is related to the staged, quarantined `xnxxdl` consumer but is not a duplicate command or feature implementation.

**Dependencies in source:** framework globals `conn`, `db`, and `lenguajeGB`; no external npm package is used. **Target dependency if later ported:** `lib/response-style.js` (`redDragon`).

**Risk:** Medium. This is an admin-controlled setting for an adult-content time restriction; incorrect scope or persistence could silently defeat the intended group-level restriction. No active project files were modified.
