# Quarantined plugin: `config-on y off.js`

**Source:** `plugins/config-on y off.js` in `GataNina-Li/GataBot-MD` (the exact public file specified for this migration).

## Purpose
This is a general settings controller invoked with on/off-style commands and a setting name. It toggles dozens of legacy per-chat and bot-wide flags, including welcome/detection, anti-link variants, social-link filters, antidelete, admin-only mode, sticker/reaction/game features, and owner-level bot behavior. The source's root command pattern recognizes `enable`, `disable`, `true`, `false`, `turnon`, `turnoff`, `on`, `off`, `0`, and `1`; its settings are passed as arguments (for example, `.on antilink`). It does not declare a fixed plugin alias array.

## Why this is not runnable in REDDRAGON
The fetched source reads and mutates `global.db.data.chats`, `global.db.data.settings`, `global.opts`, and legacy language globals. The REDDRAGON runtime instead exposes session-level `getUserConfig`/`setUserConfig`; there is no compatible per-group legacy config store or matching set of feature consumers for most of these flags. Saving those values under user config would make the command appear to work while leaving group protection and the other features unchanged. The source also constructs a legacy interactive list and uses reply/name helpers absent from the target context. A partial settings imitation would not preserve this plugin's broad feature intent, so no executable code was staged.

## Duplicate family and alias guidance
There is no direct root-alias collision in the active command registry for the source's on/off-style entry points. However, the source includes `antilink`/`antilink2` and antidelete settings, overlapping the existing `plugins/protection.js` `antilink` and `antidelete` command family. Do not register a second `antilink` or `antidelete`; if a separately approved anti-link settings command is later implemented, use **`antilink3`** (and check the live registry again first). A numbered alias would not solve the missing group-settings persistence or implement unsupported features.

## Risk and review
**High risk/high impact.** This controller can change group moderation and bot-wide behavior, including public/self mode, restrictions, anti-call/anti-spam, anti-private, and message-filter settings. The source includes some admin/owner checks, but its legacy role model cannot be copied as-is; any future port must enforce the target's verified owner/admin gates and use explicitly supported configuration APIs. No unsafe remote code execution, credential/session exfiltration, unbounded mass messaging, or destructive data/session wipe was found in the inspected file. The `node-fetch` and `fs` imports are unused. No executable code was staged; this file is documentation only.
