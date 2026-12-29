# Blocked migration: `rpg-miEstado.js`

- **Source:** `plugins/rpg-miEstado.js` (GataNina-Li/GataBot-MD)
- **Type:** Command plugin
- **Status:** Blocked; no runnable plugin was generated
- **Source aliases:** `miestado`

## Purpose

Lets a WhatsApp user set or view a personal mood/status value. The source writes the supplied text to `global.db.data.users[m.sender].miestado`; without text it displays the stored value and an example. It also constructs an emoji-and-description list, but never sends that list, so the actual source behavior is free-form text rather than an interactive picker.

## Why it is blocked

The target plugin context has no per-WhatsApp-user profile store or accessor. Its available `getUserConfig` / `setUserConfig` helpers are scoped to the bot session, not the invoking user; using them would make users overwrite one another's status and would not preserve the source's behavior. The legacy `global.db.data.users`, `conn.getName`, and `sendButton` / interactive-list APIs are also not part of the target contract. No guessed persistence layer or replacement data model was introduced.

## Safe port requirements

Provide a durable user-scoped profile/status read-and-write API in the target context. Then implement `miestado` with the target Baileys socket and `lib/response-style.js` (`redDragon`), translating prompts into English. The alias `miestado` is not currently registered in the target plugin command list, and there is no duplicate command group identified. This is a low-risk personal-profile feature; it does not perform moderation or administrative actions.

No extra npm dependencies are needed by the source. No active plugin, library, configuration, or package file was modified.
