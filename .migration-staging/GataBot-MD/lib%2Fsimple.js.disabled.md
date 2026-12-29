# Quarantined: `lib/simple.js`

**Source:** `GataNina-Li/GataBot-MD`, `lib/simple.js` (inspected from the specified raw URL; 78,873 bytes, 3,117 lines).

**Purpose:** A large Baileys socket-extension library providing media/message helpers, message serialization and forwarding, group metadata caching, contact/button senders, and global prototype extensions. It is not a command plugin and defines no command aliases.

**Why it is not runnable here:** The source is ESM with top-level `await`, while this project requires CommonJS. It relies on source-specific globals (`global.opts`, `global.db`, `store`, `wm`, `author`, `md`, `ephemeral`, `S_WHATSAPP_NET`) and a `./store.js` module not present in the target. Target dependencies `chalk`, `node-fetch`, `awesome-phonenumber`, and `jimp` are absent; the target Baileys fork also lacks the source's `makeWALegacySocket` export. Porting the entire 3,117-line socket monkey-patch safely would require broader API and behavior validation.

**Safety quarantine:** `copyNForward` supports removing the view-once marker and forwarding the enclosed content (`readViewOnce` branch, source lines 2129–2136), which bypasses the sender's view-once constraint. `fakeReply` also constructs replies with a caller-supplied apparent sender. Neither behavior is enabled in staging. Inspection found no arbitrary code execution, credential/session exfiltration, unbounded mass-send loop, or destructive session/data wipe pattern.

A future reviewed port should be a deliberately scoped CommonJS module using target-compatible Baileys APIs, omit view-once unwrapping and sender-spoofing, avoid global prototype mutation, and validate each retained helper independently. The source also has repeated `resize` and `sendGroupV4Invite` property definitions. No moderation/admin action was found to require owner/admin gating.