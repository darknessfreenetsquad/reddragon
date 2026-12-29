# Quarantined plugin: `propietario(a)-cleartmp.js`

**Status:** Quarantined; not runnable.

The inspected source registers owner-only commands `cleartmp`, `cleartemp`, `borrartmp`, `eliminartmp`, and `borrartemp` (the source repeats `borrartemp`). When invoked, it enumerates every entry directly inside the operating system temp directory and the plugin-relative `../tmp` directory, then unlinks each entry without filtering, confirmation, or recovery. This is an unbounded destructive data wipe and is intentionally not ported to executable code.

Do not enable this behavior. If temporary-file cleanup is later required, implement a narrowly scoped, explicit allowlist with safe path validation and safeguards, and obtain owner confirmation before deletion. No active plugins, libraries, or package metadata were changed.
