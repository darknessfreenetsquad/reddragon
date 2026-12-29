# Quarantined source plugin: `plugins/jadibot-broadcast.js`

**Status:** Quarantined; do not load or activate as a plugin.

**Purpose:** The source command `bcbot` forwards a supplied or quoted message to every currently connected sub-bot, then reports the recipient count and links.

**Reason for quarantine:** This is unbounded mass messaging across all active sub-bot sessions. The source has no recipient cap, confirmation step, or per-recipient error/rate controls. Its source-level owner-only flag is a useful gate, but is insufficient to make this unrestricted fan-out safe. The behavior is intentionally not adapted into runnable code.

**Requirements before reconsidering:** Require owner authorization in the target handler, enforce an explicit small recipient cap and rate limits, require an explicit confirmation step, handle failures without silently continuing uncontrolled sends, and provide clear audit/reporting. No session data is exposed by the inspected source, and it does not execute remote code or wipe data.
