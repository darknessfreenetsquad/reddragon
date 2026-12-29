# Quarantined plugin: `plugins/propietario(a)-backup.js`

**Status:** Quarantined; no runnable plugin was staged.

The inspected source registers the aliases `backup`, `respaldo`, and `copia`. Its active handler can send the bot's `creds.json` session credentials to a WhatsApp account, and can archive and send the `database` and `GataJadiBot` directories. The legacy commented-out handler also sends both database and session credential files. These actions expose credentials/session material and potentially sensitive stored data, so this feature is intentionally disabled rather than ported into a runnable plugin.

The source declares owner-only access, but that gate does not make exporting session credentials safe to enable. No active plugin/library files or package manifest were changed. Duplicate command-family collisions in the target project were not assessed; only the one source file specified by the request was inspected.