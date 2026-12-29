# Quarantined source: `plugins/_chatbot.js`

**Status:** Quarantined; no runnable plugin was staged.

This source is an automatic per-message `before` hook, not a command plugin compatible with RedDragon's required `{ commands: string[], async run(ctx) }` interface. Recasting its broad keyword matching as a command would change its behavior. The intended AI conversation branch is currently unreachable because an unconditional `return` appears immediately before it. Removing that return would expose unverified third-party API calls and code that depends on GataBot-specific imports, globals, and connection helpers that are not provided by the target context. Other active hook behavior includes unsolicited hosting/payment promotions and legacy audio/forwarding helpers; those do not belong in a safe command-only port without an explicit redesign.

Source-observed text triggers include `bot`, `simi`, `simsimi`, `gatabot`, `alexa`, `infohost`, `e`, `reglas`, and `normas`; they are not registered prefix-command aliases. No matching target plugin family was found in the local plugins or migration notes, so no duplicate group or numbered alias is suggested.

A future implementation should be a deliberately scoped command plugin with an approved AI provider, request limits, explicit privacy disclosure, safe fallback behavior, and English responses. Do not activate this source or remove the early return as a workaround. This quarantine note contains no runnable code.