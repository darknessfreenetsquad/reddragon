# Quarantined plugin: `reporte-conversacion.js`

**Source:** `plugins/reporte-conversacion.js` from `GataNina-Li/GataBot-MD` (the exact public source specified for this migration).

**Disposition:** Quarantined; this note intentionally contains no runnable implementation.

The fetched file is entirely commented out. Its intended `before` hook would inspect direct/private chats, retain each sender's phone number in `global.db.data.users`, assemble the sender's number and message text (including quoted text), and send that content to a hard-coded WhatsApp recipient (`593968585383@s.whatsapp.net`). It also uses composing-presence updates while constructing the report. This is covert forwarding of private conversation content to a fixed third party and is not safe to adapt or enable.

No command aliases are defined in the inspected source. Do not restore, activate, or port this behavior. A safe replacement would require an explicitly disclosed, consent-based reporting flow with an authorized destination and appropriate privacy controls.
