# Quarantined: `_porn-detector.js`

**Source:** `plugins/_porn-detector.js`<br>
**Type:** Baileys bot plugin<br>
**Status:** Quarantined; no runnable JavaScript port is staged.

The inspected source is wholly enclosed in a block comment, so it is inert as published. The commented-out code appears intended to detect adult content in group images, stickers, view-once images, and image links, then reply and delete a detected message when the `antiPorn` chat setting is enabled and the bot is an administrator.

It is not safe to activate as-is: it uploads media to an external image host, sends resulting URLs to `api.alyachan.dev` with a hard-coded API key, and automatically deletes messages. The source also uses legacy/global state and APIs and has no owner/admin authorization beyond checking bot-admin status. These behaviors create privacy, credential, and moderation risks and cannot be responsibly adapted without an approved replacement detector, explicit media-sharing policy, and appropriate moderation authorization. Keep this feature disabled pending review; do not copy the embedded key into the target project.

**Command aliases:** None; the source defines a `before` message hook rather than a command handler.<br>
**Dependencies referenced by the commented code:** Baileys `downloadContentFromMessage`, `../lib/uploadImage.js`, `../lib/webp2mp4.js` (`webp2png`), `node-fetch`, `axios`, and Node `path`; `axios` and `path` appear unused.<br>
**Risk:** High, due to external media upload, hard-coded service credential, and automatic group-message deletion.
