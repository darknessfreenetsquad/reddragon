# Quarantined plugin: owner XP subtraction

**Source:** `plugins/propietario(a)-eliminar-Exp.js` (GataBot-MD)

This group-only, owner-only command subtracts a requested EXP amount from a mentioned participant. Its distinct source aliases are `eliminarxp`, `eliminarexp`, `eliminarexperiencia`, `quitarexperiencia`, `quitarxp`, `quitarexp`, `delexperiencia`, and `delxp` (`quitarexp` appears twice in the source list).

It is not staged as runnable code because the source mutates `global.db.data.users[who].exp`, while the supplied REDDRAGON context and project do not expose a compatible EXP persistence/store API. Guessing a storage contract or relying on an undeclared global could fail silently or alter the wrong data. The source also assumes legacy mention parsing and message helpers that are not part of the stated target contract. A paired EXP-grant command is already quarantined for the same storage incompatibility; this command has no alias overlap with that grant command.

No hidden remote-code, credential-exfiltration, mass-messaging, or session/data-wipe behavior was found in this source. EXP changes still affect user progression and must remain owner-gated if later ported. A safe runnable port requires an explicitly supported EXP storage API and validation of the selected group participant and a finite positive integer amount. No active plugin, library, or package file was changed.