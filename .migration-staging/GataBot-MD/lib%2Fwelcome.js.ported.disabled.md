# Port blocked: `lib/welcome.js`

The requested source was fetched and inspected. It exports an SVG welcome-card renderer that turns an SVG template into an image and embeds a barcode, avatar, title, name, text, and background.

This library cannot be safely staged as runnable code in the target project: its required `src/welcome.svg`, avatar and background assets are absent, as are `xmldom`, `jsbarcode`, `jsdom`, and the external ImageMagick `magick`/`convert` executable. The target package metadata must remain unchanged, and a module requiring these missing resources would fail at load or render time. This is a library rather than a plugin, so it has no command aliases and does not implement the plugin loader's `{ commands, async run(ctx) }` contract.

No active files were changed. To port later, supply compatible template/assets and explicitly authorize adding or replacing its rendering dependencies with ones available in the target environment.