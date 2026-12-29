# Quarantined plugin port: monthly RPG reward

**Source:** `plugins/rpg-monthly.js` (GataNina-Li/GataBot-MD)

**Status:** Blocked from runnable staging pending a compatible RPG data adapter.

This plugin awards randomized monthly RPG resources, with larger reward ranges for premium users, and enforces a five-day cooldown using `lastmonthly`. Its aliases are `monthly`, `cadames`, `mes`, `mensual`, and `entregadelmes`.

The source mutates `global.db.data.users[m.sender]` directly, reads premium and cooldown fields, increments a set of RPG inventory fields, and formats resource names through `global.rpgshop.emoticon`. It also relies on undeclared globals and legacy connection methods (`fkontak`, `wm`, `conn.reply`, `conn.sendMessage`, `conn.parseMention`). The target plugin contract provides a `ctx` with socket/message/group/config helpers, but no documented RPG user-store or inventory API. Guessing a storage schema or modifying a configuration object could silently award resources incorrectly or corrupt persisted balances. Therefore this source is not emitted as runnable code until a supported user/economy adapter is available.

**Safety notes:** No remote code execution, credential/session access, mass messaging, or destructive wipe behavior was found. The reward logic changes player balances and should be treated as a medium-impact economy operation; enforce the target's normal per-user cooldown and persistence guarantees when adapting. The imported `node-fetch` is unused. The five-day interval is `432000000` ms. The source's absent `lastmonthly` value can bypass its initial cooldown check if the user record is not initialized.

**Duplicate/collision check:** The aliases form one monthly-reward command family. This review inspected only the requested source file, so collisions with other staged or active plugins cannot be verified; check before activation and use a numbered alias only if an actual collision is found.
