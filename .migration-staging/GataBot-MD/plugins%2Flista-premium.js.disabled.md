# Blocked migration: `lista-premium.js`

- **Source:** `plugins/lista-premium.js` (GataNina-Li/GataBot-MD)
- **Type:** Command plugin
- **Status:** Blocked; no runnable plugin was generated
- **Source aliases:** `listapremium`, `listpremium`

## Purpose

Lists users marked as premium and shows whether the invoking user has premium status. The source obtains both values from `global.db.data.users`, resolves names through `conn.getName`, and sends a reply with tagged mentions.

## Why it is blocked

The target contract provides a Baileys socket and message context but no documented premium-user registry or accessor. The target configuration also contains no premium-user list. The legacy `global.db.data.users` and `conn` APIs are not part of the supplied target contract, so substituting guessed storage or contact APIs would be unsafe and could create a nonfunctional command. This note is intentionally not runnable code.

## Safe port requirements

Provide a documented premium-user read API, then port the list using the target socket and response helper (`lib/response-style.js`, `redDragon`). Restrict access to the bot owner because the roster exposes user identifiers; avoid revealing full JIDs to non-owners. The related staged `_premium.js` item handles subscription expiry, but it is a lifecycle hook and does not share these command aliases, so no alias collision is identified.

No active project files or package files were modified.
