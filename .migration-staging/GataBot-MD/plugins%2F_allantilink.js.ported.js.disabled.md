# Quarantined plugin: `_allantilink.js`

**Source:** `plugins/_allantilink.js` in `GataNina-Li/GataBot-MD` (the single public source file specified for this migration).

## Purpose
The source is a WhatsApp group anti-link middleware hook. When enabled per social platform, it warns about a matching link, deletes the triggering message, and removes the sender from the group. It covers TikTok, YouTube, Telegram, Facebook, Instagram, Twitter/X, Discord, Threads, and Twitch.

## Why this is not runnable in REDDRAGON
The source exports a legacy `handler.before` hook and expects middleware arguments (`m`, `conn`, admin flags), legacy globals (`global.db`, `mid`), and per-chat properties such as `antiTiktok` and `antiYoutube`. REDDRAGON's plugin contract is `{ commands: string[], async run(ctx) }`; its command runner is not an always-on message hook. Translating the hook into a command would not enforce incoming links, while adding a listener or changing active protection infrastructure is outside this staging-only port. The source also uses an `node-fetch` import that is unused.

## Duplicate and alias guidance
This belongs to the **antilink** feature family, already handled by `plugins/protection.js` (including configurable link deletion and optional auto-kick). The source declares no command aliases. If a distinct, user-invoked settings command is later approved, use the non-colliding candidate **`antilink3`**; do not register `antilink` again. This candidate alone would not replace an incoming-message enforcement hook.

## Risk and review
**High impact:** when active, the source can remove group members automatically after detecting links. It checks that the bot is an admin and exempts admins/owners, but removal is not separately owner-gated and runs for ordinary non-admin senders. Any future implementation must require verified group-admin/owner authorization for configuration, verify the bot's current admin status before moderation, provide an explicit auto-kick opt-in, and preserve message deletion/warning behavior safely. No executable code was staged; this file is documentation only.
