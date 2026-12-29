# Quarantined plugin: `plugins/jadibot-lista.js`

- **Source:** `plugins/jadibot-lista.js` (`https://raw.githubusercontent.com/GataNina-Li/GataBot-MD/master/plugins/jadibot-lista.js`)
- **Detected command aliases:** `listjadibots`, `bots`, `subsbots`
- **Status:** Not ported; do not activate.
- **Risk:** Medium. The listing can disclose linked bot phone numbers and relies on a source-side privacy flag.

## Source behavior

This read-only command lists connected sub-bot sessions, showing each session's display name, uptime, and a WhatsApp link to start the `serbot` pairing flow. It honors a per-bot `privacy` setting by hiding the phone number and lending status, counts folders under `GataJadiBot`, and reports server uptime. It attempts to attach a randomly selected remote image and falls back to a text response if sending the image fails.

## Why it is quarantined

The target REDDRAGON runtime does not provide the source's `global.conns` linked-session registry, `global.db.data.users` privacy records, or the `GataJadiBot` session-folder convention. The target plugin context exposes the current `socket`, not an inventory of separately connected sub-bot sockets. Adapting this command against only the current socket would falsely report the primary bot as a sub-bot; fabricating session counts or omitting privacy enforcement could expose numbers contrary to the source behavior. The source also uses source-project globals such as `vsJB` and `canal1`, which have no confirmed equivalent in the target.

A future port requires an explicitly supported linked-session registry, a defined privacy policy for phone-number visibility, and a documented session-storage convention. Keep the `serbot` link and status display within that privacy policy. No owner/admin gate is needed for the source's read-only list itself, but exposing linked session identifiers should be reviewed by the owner before activation.

## Alias and family review

No active target plugin currently registers `listjadibots`, `bots`, or `subsbots`; no numbered alias adjustment is needed. Related staged sub-bot artifacts cover broadcasting, pairing-token handling, session deletion/stopping, and privacy controls, but none duplicates this connected-session list feature. No `jadibot` plugin family is active in the target plugin tree.

The source does not contain arbitrary remote code execution, credential/session exfiltration, unbounded mass messaging, or destructive session/data wipes. The `ws` import is only used to identify closed connections. Source-side built-ins include `fs`, `path`, and `url`; `ws` is an external source dependency, but none can supply the missing target session registry. No active plugin, library, or package file was changed.
