# Quarantined: Add Tokens Plugin

**Source:** `plugins/propietario(a)-añadir-Tokens.js` (GataBot-MD)

This owner-only, group-only command grants a positive token amount to a mentioned user by incrementing that user's `joincount` in `global.db.data.users`.

This plugin is not runnable in RedDragon: the target exposes no per-user token-balance store or reader, and its `getUserConfig` / `setUserConfig` helpers read and write configuration for the active bot session, not for the mentioned recipient. Storing a balance in that session configuration would create an isolated value that the target has no token feature to consume. Port only after a compatible per-user balance API and its consumers are defined.

Suggested translated aliases, subject to future collision checks: `addtokens`, `givetokens`, `givetoken`. No matching token/economy command family was found in the inspected target plugins.

The original operation is owner-gated and changes another user's balance; any future implementation must retain explicit owner gating and validate the recipient and a strictly positive integer amount.