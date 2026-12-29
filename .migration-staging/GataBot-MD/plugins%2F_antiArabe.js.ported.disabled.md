# Quarantined plugin: `_antiArabe.js`

**Source:** `plugins/_antiArabe.js` in `GataNina-Li/GataBot-MD`<br>
**Status:** Quarantined; this file is intentionally not runnable.

The source automatically bans bot users when their WhatsApp phone number begins with one of a hard-coded set of country calling prefixes. This assigns access restrictions by inferred nationality/region and can exclude people indiscriminately. It also clears the user's banned flag when their message contains certain allowed command strings, without an owner/admin authorization check. These are high-impact moderation actions and must not be ported as an active plugin in this form.

A safer redesign would require explicit owner/admin-controlled policy, transparent and non-discriminatory eligibility criteria, robust command parsing, and auditable moderation actions. No executable code has been staged.
