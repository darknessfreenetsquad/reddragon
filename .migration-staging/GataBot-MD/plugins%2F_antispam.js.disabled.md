# Quarantined: `_antispam.js`

- **Source:** `https://raw.githubusercontent.com/GataNina-Li/GataBot-MD/master/plugins/_antispam.js` (`plugins/_antispam.js`)
- **Kind:** Plugin middleware, not a command plugin.
- **Status:** Quarantined; do not activate as runnable code.

This source counts inbound messages per sender and, when its global anti-spam setting is enabled, warns senders who exceed 10 messages in a 5-second window. Repeated bursts increase escalation levels; at the third level it automatically removes the sender from the group. It also toggles user ban/spam fields and emits warning text through source-specific `mid` templates.

The target loader contract (`{ commands: string[], async run(ctx) }`) has no inbound-message `before` hook. Turning this into a normal command would only count command invocations and would not preserve the feature. The source additionally depends on GataBot-specific globals and state (`global.db`, `mid`, `m.isGroup`, `m.sender`) and connection methods that are not established by the target context. A faithful port would need a separately designed, owner/admin-controlled message-processing hook, explicit permission checks before any removal, per-chat isolation, bounded state cleanup, and reviewed English response templates. The automatic group removal is a high-impact moderation action and must not be enabled without those safeguards.

No command aliases are declared by the source; it has no command name and does not belong to a command-alias family. This note intentionally contains no executable implementation.