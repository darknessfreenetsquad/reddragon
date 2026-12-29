# Quarantined source plugin: `plugins/jadibot-finalizar.js`

**Status:** Quarantined; not runnable.

**Purpose:** Stops a connected sub-bot session from a private chat. The source recognizes `berhenti`, `stop`, and `detener`; it avoids stopping the primary bot connection and attempts to let a sub-bot resume through the `serbot` command or its token.

**Why this is not ported:** The source depends on undocumented global connection-pool state (`global.conns` and `global.conn`) that is not provided by the target plugin context. It then removes every event listener from the socket, closes its WebSocket, flips initialization state, and removes the connection from the global pool. Reproducing this with the target context's `socket` would risk disconnecting or corrupting a session without a verified lifecycle API. The target context also does not establish an authorized owner/admin check for this high-impact session-control operation.

**Safe-port requirements:** Confirm the target's documented sub-bot lifecycle/connection registry and a supported per-session shutdown method; ensure only the owner or an explicitly authorized sub-bot controller can stop a non-primary session; do not call blanket `removeAllListeners()` or mutate session-pool internals. Keep any future implementation staged until reviewed.
