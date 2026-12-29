# Quarantined source: `plugins/_content.js`

**Status:** Quarantined; not runnable and not activated.

This source is a message-wide `before` hook that populates numerous process-wide globals, constructs synthetic quoted-message metadata, randomly selects promotional channels and images, reads many hard-coded files under `./media/menus/`, and uses runtime globals such as `wm`, `vs`, `channelRD`, `canal1`–`canal4`, and `getRandomChannel`. It does not define a command list or a `run(ctx)` handler, so it cannot be safely adapted to RedDragon's command-plugin contract without inventing behavior or relying on unverified global state.

No command aliases are declared. Keep this file disabled unless the target bot intentionally adopts a separately reviewed global initialization hook and verifies every required configuration value and media asset. The source was inspected only; no active plugin, library, or package file was changed.