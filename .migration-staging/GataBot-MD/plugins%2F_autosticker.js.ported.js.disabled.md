# Disabled migration note: `_autosticker.js`

**Source:** `plugins/_autosticker.js` in `GataNina-Li/GataBot-MD`<br>
**Status:** Blocked from runnable port; not activated.

The source is a passive `handler.before` hook. In groups where `chat.autosticker` is enabled, it converts incoming images, videos up to eight seconds, and supported image/video URLs into WhatsApp stickers. It relies on source-specific global state and helpers (`db`, `conn`, `packname`, `author`, `lenguajeGB`, `gt`, and related branding values).

The target plugin contract only runs `{ commands, async run(ctx) }` for commands and does not expose a passive incoming-message hook or the source's persistent per-chat setting. Turning this into a command would not preserve the automatic behavior and would duplicate the target's existing `.to-sticker` / `.tosticker` conversion command. Therefore no runnable code is staged. To migrate faithfully, the target would first need a supported message-hook registration and persistent, authorized per-chat configuration; then media duration, download limits, and URL-fetch policy should be enforced.

No aliases were defined by the source. Existing sticker conversion is in the same feature family (`plugins/converter.js`).
