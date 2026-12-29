# Quarantined source plugin

- **Source:** `plugins/propietario(a)-update.js`
- **Aliases:** `update`, `actualizar`, `gitpull`
- **Purpose:** Pull the latest bot changes from Git and report update/conflict status.
- **Risk:** High. The source runs `execSync('git pull' + (m.fromMe && text ? ' ' + text : ''))`, concatenating supplied text into a shell command. This creates a shell-injection/arbitrary-command-execution path and also modifies the deployed bot code by pulling repository changes. The owner-only decorator does not make shell interpolation safe.
- **Duplicate family:** `update` conflicts with the existing REDDRAGON `plugins/update.js`, which already registers `update` and provides an owner-gated update status check. Do not register these aliases alongside it; if a separately designed, safe replacement is ever approved, assign a distinct alias (for example, `update2`) and do not execute arbitrary shell input.
- **Disposition:** Quarantined; this note intentionally contains no runnable plugin code. Do not enable the source as-is. Any safe replacement should use fixed-argument process execution, avoid applying remote code changes from chat, and retain explicit owner gating.
