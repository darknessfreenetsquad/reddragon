# Quarantined source: `plugins/jadibot-serbot.js`

**Status:** Quarantined; not ported as runnable code.

**Purpose in source:** Registers `jadibot`, `serbot`, `rentbot`, and `code` commands to create and reconnect secondary WhatsApp/Baileys sessions using QR codes, pairing codes, or an encoded credentials token.

**Why this is disabled:** The inspected source constructs a shell command from concatenated Base64 literals and passes it to `child_process.exec`. Decoding those literals would be required to understand the hidden command, so it cannot be treated as safe. The source also accepts Base64-encoded session credentials from chat input and writes them to an authentication directory; it sends session-related details to a global channel and follows configured newsletters. On disconnect reasons 401/405 and 403 it recursively removes the session directory, an explicitly destructive credential/session wipe. Its reconnect loop can start and manage persistent secondary sessions. Porting these behaviors as a runnable command would create arbitrary command-execution, credential exposure, hidden data-sharing, and destructive-session risks.

**Aliases observed:** `jadibot`, `serbot`, `rentbot`, `code`. These are aliases within the same source command family; check the target bot for an existing sub-bot/session-pairing family before choosing any numbered variant.

No executable plugin was created. Reconsider only after independently auditing and removing the hidden shell command, user-supplied credential import, unapproved outbound sharing/follow behavior, and destructive session-directory deletion; then require explicit owner authorization and secure credential/session lifecycle controls.