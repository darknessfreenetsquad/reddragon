# Quarantined plugin: `propietario(a)-exec2.js`

**Status:** Quarantined; do not activate or port as runnable code.

The inspected source defines an owner-only handler with a custom `$ ` prefix. It constructs a shell command from the supplied command/text and runs it through Node.js `child_process.exec`, then replies with captured stdout and stderr. This is unrestricted shell execution, which can execute arbitrary commands and cause data loss, compromise credentials, or otherwise take control of the bot host. Its owner check does not make this behavior safe to enable.

**Source:** `plugins/propietario(a)-exec2.js` at `GataNina-Li/GataBot-MD` (master).

**Potential alias:** `$` (custom prefix `$ `); the source's regular-expression command field is empty. No repository-wide duplicate check was performed.

A safe replacement would need a narrowly defined allowlist of explicitly approved operations; that is not equivalent to this feature, so no runnable implementation is provided. No active plugins, libraries, or package manifest were modified.