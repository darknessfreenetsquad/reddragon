# Migration blocked: RPG leaderboard plugin

Source: `plugins/prueba-rpg.js` (the specified public source file only).

The source implements `.liga` / `.league`, a paginated leaderboard over RPG user fields (`exp`, `limit`, `level`, `role`, `money`, `joincount`, and `premium`). This target bot’s actual plugin context does not provide RPG user records, and its local store has no RPG profile data or matching leaderboard helpers. The source also depends on source-project globals (`global.db`, `rpg.emoticon`, and sorting/formatting helpers) that are not available here. A runnable port would therefore require inventing or introducing an unsupported data source, so no executable plugin was staged.

Both aliases are available in the active command registry at inspection time. No active files or dependencies were changed. Revisit only after a compatible RPG profile store and its data contract are explicitly established.