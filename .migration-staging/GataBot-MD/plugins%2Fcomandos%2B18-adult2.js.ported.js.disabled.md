# Quarantined plugin: `plugins/comandos+18-adult2.js`

**Status:** Quarantined; do not load or activate.

The inspected source defines 92 aliases for delivering explicit adult/NSFW images and GIFs across 46 themes. Some categories target anime franchises or named characters (including Kanna) without verifying that returned media depicts adults. The source's legacy `modohorny` and optional time-window checks depend on `global.db`; the group-mode check does not protect private chats. These are not reliable age or consent safeguards, so no executable port was staged.

The source also depends on legacy globals (`APIs.nekobot`, `APIs.purrbot`, `global.db`, and multiple image arrays), `moment-timezone`, `node-fetch`, `../lib/sticker.js`, and legacy `conn.sendFile` behavior. Those dependencies and policy controls are not established by the target plugin context. The inspected handler contains remote media retrieval and static external image URLs; no arbitrary code execution or session/data-wipe behavior was identified.

A prior staged adult-image plugin (`comandos+18-adult.js`) is in the same duplicate family. Exact alias overlap: `pornochica`. If a reviewed safe subset is ever approved, use `pornochica3` for this source's colliding alias (the source already uses `pornochica2` for another category) and recheck aliases before activation. No active plugin files, libraries, or package metadata were modified.