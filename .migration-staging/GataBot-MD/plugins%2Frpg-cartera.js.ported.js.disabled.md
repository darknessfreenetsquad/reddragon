# Quarantined plugin: `plugins/rpg-cartera.js`

**Status:** Quarantined; not runnable or activated.

This source displays a user's RPG wallet, including premium status and the `exp`, `limit`, and `money` values, then offers buttons to open inventory or the menu. Its aliases are `bal2`, `cartera`, `wallet`, `cartera2`, and `balance2`.

The target project does not expose a wallet/profile data store in the plugin context or database schema. The source depends on legacy `global.db.data.users`, `global.rpgshop.emoticon`, `conn.getName`, `conn.sendButton`, and menu/image globals; these APIs are not compatible with the target Baileys plugin contract. Porting without an established data provider would fabricate or misreport balances, so no runnable command was produced. Revisit only after a compatible wallet store and its API are defined. No active files were modified.