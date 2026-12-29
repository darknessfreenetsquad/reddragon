# Quarantined plugin: `so-a.js`

**Purpose:** The source responds to a very broad `a`/`A`/`ª` (including empty-command) trigger by sending `./media/a.mp3` as a push-to-talk audio message and adding 100 money plus 100 experience to the caller. In groups it checks the legacy chat `audios` setting first.

**Why it is not runnable:** The target has no `media/a.mp3` asset and exposes no compatible durable RPG wallet/experience mutation API to plugins. The source's custom-prefix trigger also fires far more broadly than an explicit command, allowing repeated reward farming. Its legacy `conn.sendFile` and `db.data` interfaces do not match the target's CommonJS Baileys plugin context. No source changes were made to active files.

**Source aliases/triggers:** `a`, `A`, `ª`, and an empty command; the target loader only accepts lowercase alphanumeric/hyphen command names, so only a deliberate `a` alias could be represented. No matching one-letter alias or duplicate audio-command family was found in the active plugins. Do not enable until an approved audio asset, explicit command semantics, and safe reward/cooldown rules are defined.