# Quarantined plugin: premium pass purchases

Source: `plugins/rpg-obtener_premium.js` from GataNina-Li/GataBot-MD.

This plugin sells eight premium passes by debiting per-user RPG balances and updating persistent premium status/expiry. The target REDDRAGON plugin context and local project do not provide the source's `global.db.data.users` RPG economy store, so these transactions cannot be ported with reliable balance checks, persistence, or atomic debit-and-entitlement updates. The source also accepts unbounded numeric quantities, which would require explicit safe limits in any future port.

Do not activate as-is. Revisit only after a supported persistent per-user RPG economy API is available and the purchase quantities and currency mappings have been validated. The source's display-only premium catalog is not staged separately because its advertised purchases depend on the same unavailable economy.

Source aliases: `comprar`, `prem1`–`prem8`, `premium`, `vip`, `prem`, `pass`, `pase`. No collision with currently declared active plugin aliases was found during staging. This is a self-service virtual-currency purchase, not a moderation/admin action; owner/admin gating is not inherently required, but balance and entitlement integrity are essential.
