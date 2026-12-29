# Quarantined plugin: owner XP grant

**Source:** `plugins/propietario(a)-añadir -Exp.js` (GataBot-MD)

This owner-only, group command grants XP to a mentioned user. Its aliases are `añadirxp`, `añadirexp`, `añadirexperiencia`, `darexperiencia`, `darxp`, and `darexp`.

It is not staged as runnable code because the source mutates `global.db.data.users[who].exp`, while the supplied Red Dragon plugin context exposes no compatible XP persistence/store API. Guessing a storage contract or falling back to an undeclared global could silently corrupt or fail to update user state. The source also assumes legacy `conn` methods and mention parsing that are not part of the stated target contract.

A safe port needs an explicitly supported XP storage API and confirmation of whether this command family already exists. Any eventual implementation should remain owner-gated; it changes user progression state. No active plugin, library, or package file was changed.