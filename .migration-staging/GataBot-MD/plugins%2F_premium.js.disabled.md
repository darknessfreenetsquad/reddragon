# Quarantined migration: `_premium.js`

- **Source:** `plugins/_premium.js` (GataNina-Li/GataBot-MD)
- **Type:** Lifecycle plugin, not a command plugin
- **Status:** Quarantined; no runnable plugin was generated

## Purpose

The source's `before(m)` hook checks the sender's premium subscription timestamp. When an active premium subscription has expired, it sends the user a tagged notice and clears `premiumTime` and `premium` in the global user database. Broadcast chats are skipped.

## Why it is not ported

The target loader requires `{ commands: string[], async run(ctx) }`, while this source depends on a `before` lifecycle hook. The supplied target context has no compatible per-message lifecycle registration or premium-user database accessor. Converting this into a command would change the feature's behavior and would not automatically expire subscriptions. The original also relies on legacy globals `global.db` and `lenguajeGB`, neither of which is part of the stated target contract.

## Migration requirements

Port only after the target exposes a supported lifecycle hook and a documented premium-user store/mutation API. Keep expiration checks limited to the current sender, skip broadcast chats, use the target's English response style, and confirm the timestamp units and expiry boundary before changing entitlement state.

No active project files were modified. This note is not runnable code.
