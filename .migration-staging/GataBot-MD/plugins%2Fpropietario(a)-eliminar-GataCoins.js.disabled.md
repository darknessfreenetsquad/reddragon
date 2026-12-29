# Port blocked: remove GataCoins

- **Source:** `plugins/propietario(a)-eliminar-GataCoins.js` (GataBot-MD; type: plugin)
- **Status:** Quarantined; this note is intentionally not runnable code.
- **Purpose:** Owner-only, group-only command that deducts a requested GataCoin amount from a mentioned group member and confirms the deduction in chat.
- **Source aliases:** `eliminargatacoins`, `eliminargata`, `eliminarcoins`, `quitargatacoins`, `quitargata`, `quitarcoins`, `delgatacoins`, `delgata`, `delcoins`.
- **Suggested numbered alias:** None needed; these aliases do not collide with an active target plugin. The staged add/remove GataCoin family is related balance administration, not an alias duplicate.

The inspected source directly decrements `global.db.data.users[who].money`. The target runtime does not expose a compatible per-recipient balance store or economy API. Its `getUserConfig` / `setUserConfig` helpers manage the active bot session's configuration, not a mentioned user's balance, and the project has no GataCoin consumer or balance contract. Substituting session configuration would create isolated values that do not preserve the feature's behavior. Do not activate this plugin until a supported per-user economy API and balance semantics exist.

This is a high-impact administrative balance mutation and must remain strictly owner-gated. Any future implementation should validate a positive safe-integer amount, confirm the recipient and existing balance, prevent deductions below zero, and report the actual deducted amount. The inspected source contains no arbitrary remote code execution, credential/session exfiltration, unbounded mass messaging, or session/data wipe behavior.
