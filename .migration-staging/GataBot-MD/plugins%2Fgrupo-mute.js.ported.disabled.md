# Quarantined plugin port: `plugins/grupo-mute.js`

**Status:** Quarantined; not runnable.

The inspected source provides `mute` and `unmute` commands. It selects a mentioned, quoted, or text-specified user and toggles that user's `global.db.data.users[...].mute` flag; its intended bot-side enforcement is external to this plugin. The supplied target context does not specify a compatible persistent user-state API or the enforcement contract, so implementing the flag with guessed configuration helpers would be unsafe and could silently fail to mute or unmute users.

The original is obfuscated. Its code also downloads remote thumbnails and builds synthetic location-message/vCard payloads for announcements; those presentation behaviors are unnecessary and have not been carried over. A runnable port should wait until the target's user-state and mute-enforcement interfaces are confirmed. Any eventual moderation implementation should require group membership, group-admin authorization, and bot-admin authorization where needed; preserve protections against muting the bot, group creator, or self-demuting; and send a plain, locally generated English confirmation rather than synthetic media.

**Aliases observed:** `mute`, `unmute` (distinct commands; no duplicate family can be established from the inspected file alone).
