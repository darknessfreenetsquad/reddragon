# Quarantined: `mensajeoficial2`

**Source:** `plugins/propietario(a)-notificar2.js` from GataBot-MD (plugin).

This file is entirely block-commented, so it registers no runnable command as fetched. The commented implementation attempts to join nine groups using invite codes, then send the supplied message to every group while mentioning every participant. The nine `grupoOficial*` values are placeholders (`nn`, `nnn`, and similar), not usable invite links. It also contains a hard-coded phone-number allowlist and relies on legacy globals and APIs.

This behavior is intentionally quarantined: enabling it would produce group-wide mass mentions, require the bot to join external groups, and allow repeated announcements with no recipient-level consent or rate limit. Do not activate it. Any replacement should require the target bot's owner authorization, verify consent for each destination, avoid mentioning all members, and enforce strict destination and rate limits.
