# Port blocked: add GataCoins

Source: `plugins/propietario(a)-añadir-GataCoins.js` (GataBot-MD).

This owner-only, group-only command grants a positive amount of GataCoins to a mentioned group member and confirms the award in chat. The source mutates `global.db.data.users[who].money` directly. The target plugin context/config available for this migration does not expose a compatible user-economy store or an initialized recipient balance, so there is no safe, supported way to preserve the feature's behavior. Do not activate or adapt the balance mutation until the target provides an explicit economy API and its balance semantics.

The source aliases are `añadirgatacoins`, `añadirgata`, `añadircoins`, `dargatacoins`, `dargata`, and `darcoins`. The target loader accepts only lowercase ASCII letters, digits, and hyphens, so the accented alias would need normalization if a supported implementation is later provided. The operation must remain owner-gated (and should remain group-scoped); crediting balances is a high-impact administrative action. No destructive or hidden behavior was found in the inspected source.
