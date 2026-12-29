# Migration blocked: `_MID-GB.js`

Source: `plugins/_MID-GB.js` in `GataNina-Li/GataBot-MD`.

This file is middleware, not a command plugin: its `before` hook reads `global.db.data.users[m.sender].midLanguage`, selects the English or Spanish dictionary from `../lib/multi-language/_default.js`, and assigns it to `global.mid`. It provides no command aliases and does not implement the target loader's `{ commands: string[], async run(ctx) }` contract.

No runnable adaptation was staged. The target context described for this migration does not provide the source middleware hook, per-user language store, or dictionary module; inventing these would change behavior. In addition, writing a per-user selection into mutable `global.mid` risks cross-user locale leakage. Port only after the target explicitly provides a compatible localization lifecycle and per-user language API; avoid a shared mutable locale global.
