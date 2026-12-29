# Quarantined plugin: `plugins/propietario(a)-exec.js`

**Status:** Disabled; intentionally not ported to runnable code.

**Purpose in source:** Provides an owner-only interactive JavaScript evaluation command, accepting code after `> ` or `=> ` and returning its result.

**Why quarantined:** The implementation constructs and executes an async function from user-supplied text inside the bot process. The evaluated code receives `process`, `require`, the bot connection, the message, handler, arguments, group metadata, and module/export objects. This is unrestricted in-process code execution with access to runtime secrets and destructive capabilities. Although the source checks a root-owner flag, that gate does not make this feature safe to enable or expose. Do not restore it as a command or attempt to make it runnable as part of this migration.

**Source-specific observations:** The source imports `syntax-error` and Node.js `util`, `url`, `path`, and `module` facilities. It also uses a custom `Array` subclass and limits `print` calls, but neither measure constrains the evaluated code. Source handler patterns are `> ` and `=> `.

**Migration guidance:** No executable adaptation was produced. If a future maintenance workflow needs diagnostics, implement narrowly scoped, fixed-purpose commands without evaluating supplied code or exposing process/module/connection internals, and enforce explicit owner authorization.
