# Blocked migration: `rpg-listprem.js`

- **Source:** `plugins/rpg-listprem.js` (`GataNina-Li/GataBot-MD`)
- **Type:** Command plugin
- **Status:** Blocked; no runnable plugin was generated
- **Source aliases:** `listprem`, `premlist`, `listavip`, `viplista`

## Purpose

Shows the invoking user's premium status and remaining time, then lists premium users with their names, WhatsApp number links, and remaining or expired time.

## Why it is blocked

The source reads premium records from `global.db.data.users` and resolves display names through the legacy `conn.getName` API. The target contract provides no documented premium-user registry or compatible name resolver, and the target configuration does not define a premium list. Guessing an alternate store or inventing persistence would risk incorrect status and a nonfunctional command. The source also uses legacy reply/chat APIs and references an undefined `key` in its optional delayed message-deletion callback.

A related staged feature exists at `plugins%2Flista-premium.js.disabled.md` (aliases `listapremium`, `listpremium`): it has the same premium-roster purpose, although none of the aliases exactly collide. Treat these as the `premium-user-list` duplicate family; do not add aliases across them without an intentional merge.

## Safe port requirements

Provide a documented premium-user read API and target-compatible name resolution before porting. Restrict roster access to the bot owner because it exposes user identifiers and premium status. Use the target socket and `lib/response-style.js` (`redDragon`) for output. The staged source is not activated, and no active plugin, library, or package file was modified.
