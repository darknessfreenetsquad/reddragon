# Quarantined: `plugins/jadibot-codeToken.js`

**Status:** Not ported; do not activate.

This command reads `./GataJadiBot/<user-id>/creds.json`, base64-encodes the session credentials, and sends them in a chat message as a `.serbot` command. This exposes reusable WhatsApp session credentials and is therefore quarantined as credential/session exfiltration. No runnable implementation is staged.

Source command alias: `codetoken`. No matching active alias or duplicate command family was found in the target project's active plugins. Suggested action: do not add an alias unless a future safe redesign removes credential export entirely.