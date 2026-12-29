# Migration blocked: `setprefix`

**Source:** `plugins/propietario(a)-setprefix.js` (GataBot-MD)

The source implements an owner-only command to set, remove, or disable the bot command prefix. Its behavior cannot be ported meaningfully against the current REDDRAGON runtime: `pair.js` parses commands using the static `config.PREFIX` before creating plugin context, and the supplied `getUserConfig` / `setUserConfig` helpers persist per-session settings that the dispatcher does not consult for prefix matching. A plugin that only saved a custom value would falsely report success while commands continued to require the configured prefix.

Do not activate a port until prefix matching and command dispatch are deliberately updated to read a validated persisted prefix. No active plugin, library, or package file was changed. The source command is owner-only; retain that gate if revisited. Suggested alias: `setprefix`. No existing prefix-setting command was found in the target plugins.
