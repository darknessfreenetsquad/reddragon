# Quarantined plugin: `jadibot-privacidad.js`

- **Source:** `plugins/jadibot-privacidad.js`
- **Detected command alias:** `setconfig`
- **Status:** Not ported; do not activate.

## Source behavior

The command looks up a linked sub-bot by sender JID in `global.conns`, then reads and writes `global.db.data.users[bot.user.jid]`. It offers two switches: `privacy` controls whether that bot's number appears in a bot list, and `prestar` controls whether users may use the bot to join groups.

## Why it is quarantined

The target REDDRAGON runtime does not expose the source's `global.conns` linked-sub-bot registry or `global.db.data.users` store. Its per-session `getUserConfig`/`setUserConfig` helpers do not provide the bot-list visibility or group-joining/lending mechanisms described by these settings. Replacing the source storage with ordinary user config would therefore create flags with no corresponding effect and misrepresent the feature as working.

A future port requires a deliberate linked-session registry and implementations of the privacy-list and loan/join controls. Gate changes to those sharing/admin controls to the owner (or an explicitly authorized administrator) and validate the group-join workflow; do not infer authorization from a sender JID matching a connected bot.

No active plugin, library, or package file was changed. The source contains no arbitrary remote code execution, credential/session exfiltration, mass messaging, or destructive session/data wipe behavior.
