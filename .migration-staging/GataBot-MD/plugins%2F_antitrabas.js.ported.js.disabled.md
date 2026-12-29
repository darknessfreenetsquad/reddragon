# Quarantined migration: `_antitrabas.js`

- **Source:** `https://raw.githubusercontent.com/GataNina-Li/GataBot-MD/master/plugins/_antitrabas.js` (`plugins/_antitrabas.js`, plugin)
- **Status:** Blocked from runnable port; staging only.
- **Purpose:** Intended anti-traba protection against group messages longer than 4,000 characters when the legacy `chat.antiTraba` setting is enabled.
- **Source condition:** The fetched file is entirely commented out, including its legacy `handler.before` implementation and `export default`; it is inert as provided.
- **Compatibility blocker:** The implementation depends on a `before` middleware hook and legacy globals/data (`global.db`, `lenguajeGB`, `mid`) that are not part of the required target contract `{ commands: string[], async run(ctx) }`. A command-only wrapper could change a setting but would not inspect ordinary incoming messages, so it would falsely imply that protection is active. No enforcement hook or persistence helper was established from the permitted target context.
- **Latent moderation behavior:** On a long group message, the old code exempts admins, attempts deletion when the bot is an admin, sends a warning, then removes the sender. That automatic kick is high-impact moderation and would require explicit group-admin/owner authorization to enable, reliable bot-admin checks, and a supported incoming-message hook before any runnable adaptation.
- **Aliases:** The source defines no command aliases. `antitraba` is a plausible future command name, but is not registered here.
- **Duplicate check:** No matching anti-traba command was found in the inspected target protection plugin. The existing `antilink` feature is a related but distinct moderation command, not a duplicate.

Do not activate this note as JavaScript. Revisit only when the target plugin/event architecture explicitly supports a bounded, owner/group-admin-gated message hook and per-group configuration.