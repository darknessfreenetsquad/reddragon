# Quarantined plugin: `_antitoxic.js`

- **Source:** `plugins/_antitoxic.js` from GataBot-MD.
- **Purpose:** Automatically detect a broad list of toxic terms in group messages, increment a per-user warning counter, delete matching messages, and remove the sender after four warnings.
- **Status:** Not ported to runnable code. The source is a `handler.before` message middleware, while the target loader contract exposes only `{ commands: string[], async run(ctx) }`. A command-only module cannot safely preserve automatic per-message filtering. No command aliases are present in the source.
- **Risk:** High. It performs message deletion and group-member removal; the source exempts owners/admins and requires bot-admin status, but carries a broad term list that can produce false positives. Removal would require explicit group-admin/owner authorization and a deliberate policy decision in any future implementation.
- **Expected integration needs:** A compatible per-message middleware hook; Baileys message-delete and group-participant removal operations; persistent group anti-toxic setting and per-user warning state. The source also assumes legacy globals (`global.db`, `mid`) and a legacy context (`conn`, `m.isGroup`), which are not part of the stated target command context.
- **Safety note:** No active plugin, library, or package manifest was modified. Do not activate this behavior by wiring it into the command dispatcher; port only after a reviewed event-hook design and moderation policy are available.
