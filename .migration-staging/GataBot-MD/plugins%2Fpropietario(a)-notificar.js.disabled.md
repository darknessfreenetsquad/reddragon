# Quarantined: `mensajeoficial`

**Source:** `plugins/propietario(a)-notificar.js` from GataBot-MD (plugin).

This command accepts two WhatsApp group invite links, joins both groups, and sends the caller's message to each group while mentioning every participant. That is unbounded mass messaging/mass-mention behavior, so this source is intentionally quarantined and has not been ported as runnable code.

The source marks the command owner-only, but also hard-codes a phone-number allowlist, relies on undefined `grupo1`/`grupo2` values and other globals, and has no limit on recipients or opt-in check. Do not activate it. Any replacement should require the target bot's owner/admin authorization and explicit per-group consent, avoid mentioning all members, and impose strict recipient and rate limits.
