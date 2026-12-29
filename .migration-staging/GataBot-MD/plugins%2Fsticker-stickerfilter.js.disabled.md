# Quarantined migration: sticker filter

- **Source:** `plugins/sticker-stickerfilter.js`
- **Purpose:** Apply a selected visual effect to a replied-to image and send the result as a sticker.
- **Source aliases:** `stickerfilter`, `stikerfilter`, `cs2`, `stickerefecto`, `efectosticker`, `filtrosticker`, `stickerfiltro`.
- **Status:** Not ported; intentionally disabled pending an approved, privacy-reviewed image-processing path.

The source uploads the user's image to an external image host and then sends its URL to a third-party canvas API. That exposes private user media to services outside this bot. Its implementation also depends on ESM-only local imports, legacy globals (`global.API`, user sticker-pack settings), and an undeclared sticker helper/API contract that cannot be safely assumed compatible with the requested CommonJS plugin interface. Do not activate this source as-is. A future port should use an explicitly approved processing service or local image processing, verify the compatible sticker-generation dependency, and expose only the documented `commands`/`run(ctx)` interface.
