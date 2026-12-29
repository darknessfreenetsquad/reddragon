# Quarantined plugin: user data reset

**Source:** `plugins/propietario(a)-reiniciar-usuario.js` (GataBot-MD)

This owner-only command accepts a mentioned, quoted, or supplied WhatsApp user and deletes that user’s entry from the bot’s global user database (`global.db.data.users[user]`). It then replies that the user’s data was reset. This is a destructive user-data wipe, so the plugin is intentionally not ported as runnable code. Reimplementing it requires an explicit, reviewed data-retention policy and narrowly scoped safeguards; do not enable it by simply changing this note into a plugin.

**Original command aliases:** `restablecerdatos`, `borrardatos`, `deletedatauser`.
