# Quarantined plugin: `jadibot-deleteSesion.js`

- **Source:** `plugins/jadibot-deleteSesion.js`
- **Status:** Quarantined; intentionally not ported as runnable code.
- **Purpose:** Offers commands to delete a linked sub-bot session, or directs a sub-bot user to the main bot to request closure.
- **Aliases found in source:** `deletesesion`, `deletesession`, `eliminarsesion`, `borrarsesion`, `delsesion`, `delsession`, `cerrarsesion` (case-insensitive).
- **Risk:** High. In the main-bot branch, the handler chooses a mentioned user when present (otherwise the bot itself or sender) and recursively removes `./GataJadiBot/<user-id>` with force enabled. This is a destructive session/data wipe and the source does not enforce owner/admin authorization before removal.
- **Dependencies in source:** Node.js `fs` and `path`; legacy bot globals/helpers (`conn`, `global.conn`, `lenguajeGB`); legacy message/command framework.
- **Porting note:** Do not activate unless the product explicitly approves session deletion and a reviewed implementation constrains the target to the caller's own session, adds appropriate owner/admin authorization, and confirms deletion behavior. A safe, non-destructive replacement was not inferred from the source.
- **Duplicate/collision note:** The source was inspected in isolation as requested; collisions with other project plugins could not be verified. Use a distinct session-management command name if this feature is separately reimplemented.
