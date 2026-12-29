# Quarantined plugin: `xnxxdl`

**Source:** `plugins/comandos+18-xnxxdl.js` (the specified public source file)

This plugin downloads an adult video from an xnxx URL or a per-user global search-results list, then sends the high-quality video as a document. Its source-side safeguards require the group’s `modohorny` setting and, optionally, an `horarioNsfw` time window in the `America/Guayaquil` timezone.

No runnable port was staged. The supplied target context does not define an equivalent adult-content opt-in or schedule configuration contract, so a port could not preserve the source’s group safeguards without inventing target APIs. The source also fetches a user-supplied URL without validating the URL’s scheme/host or bounding the response, creating avoidable server-side request and resource-exhaustion risks. Keep this feature disabled until an explicit target-side NSFW opt-in/time-window contract and strict URL/response limits are established.

**Declared command:** `xnxxdl` (case-insensitive). No alias or duplicate family is declared in this source file; whether another plugin already uses this name was not checked, because inspection was limited to the requested source.

**Source dependencies:** `node-fetch`, `cheerio`, `moment-timezone`.

**Risk:** High. This is adult-content downloading with group-level exposure controls and unvalidated outbound fetching. No active project files were modified.