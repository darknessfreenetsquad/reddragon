# Quarantined source plugin: owner management

- **Source:** `plugins/propietario(a)-add-owner.js`
- **Purpose:** Lists configured owners and adds or removes a phone number from the owner list.
- **Source commands:** `addowner`, `delowner`, `owners`
- **Status:** Quarantined; do not activate as runnable code.
- **Risk:** Critical. Granting or revoking bot-owner access changes privileged authorization.

The source mutates `global.owner`, a global owner registry that this target project does not provide. The target runtime authenticates owners from the session identity and configured owner number; its exposed config persistence is session-scoped and is not a global owner registry. Mutating a process-local list would neither change the runtime's authorization checks nor persist reliably across restarts. Wiring this behavior to session config would incorrectly scope ownership changes and could create misleading or unsafe access controls. Therefore no runnable port was staged. A safe port requires an explicitly supported, durable global owner registry and authorization integration, with owner-only gating and audit/recovery safeguards.

No existing staged or active plugin command aliases `addowner`, `delowner`, or `owners` were found during the requested collision check. No alias renaming is suggested. No active project files were changed.
