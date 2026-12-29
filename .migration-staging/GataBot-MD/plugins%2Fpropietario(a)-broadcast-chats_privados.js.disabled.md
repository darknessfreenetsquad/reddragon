# Quarantined plugin: private-chat broadcast

**Source:** `plugins/propietario(a)-broadcast-chats_privados.js` (GataBot-MD)

**Status:** Quarantined; this note intentionally contains no runnable plugin code.

The source implements an owner-only command that takes text (or a quoted message) and sends it to every WhatsApp user found in the global user database. It spaces sends by two seconds but may target as many as 500,000 accounts. There is no consent/opt-out check or bounded, operator-selected recipient list. This is high-impact bulk messaging and is not safe to port as runnable code.

**Recognized command names:** `broadcastchat`, `broadcastchats`, `bcc`, `bcch`, `bcchat`, `bcchats`. The source documents `broadcastchats` and `bcchats` as its help aliases. No matching broadcast plugin was found among the searched staging filenames.

**Source dependencies/assumptions:** Baileys connection/reply methods and the source bot's global user database; it also imports Node.js `crypto` but the imported random-byte helper is unused. The source marks the command as owner-only.

To reconsider this functionality, redesign it around an explicitly supplied, consent-based, small recipient list and strict operator-visible limits; do not simply re-enable this implementation.