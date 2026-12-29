# Migration blocked: `jadibot-primary.js`

- **Source:** `plugins/jadibot-primary.js`
- **Type:** Plugin
- **Command alias:** `setprimary`
- **Purpose:** Let a group administrator designate one connected bot session as the group's primary responder.

This plugin is not staged as runnable code. The source depends on a shared connected-socket registry and a shared per-group `primaryBot` setting so all bot sessions can agree on which bot responds. The target runtime exposes neither through the plugin context: its available configuration helpers save per-session user configuration, and its active socket registry is not exposed to plugins. Persisting the selection in one session's user configuration would therefore neither reliably validate the selected bot nor enforce the source's promise that other bots stop responding in that group.

To port this safely, expose a shared connected-socket lookup and a shared group-scoped primary-bot setting, and ensure the bot response path enforces that setting across sessions. The source is group-admin-only; any eventual implementation must remain restricted to group administrators or the owner. No active plugin, library, or package file was modified.