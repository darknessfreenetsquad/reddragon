# Plugin port blocked: `prueba-CarouselMessage.js`

Source: `plugins/prueba-CarouselMessage.js` in `GataNina-Li/GataBot-MD`.

This file is an incomplete carousel demo, not a ready-to-use plugin. It calls the legacy `conn.sendCarousel` method, for which this target has no compatible carousel implementation, and references the undeclared variable `canal2`. The cards also contain sample labels and placeholder command IDs. Replacing this with ordinary messages or quick-reply buttons would change the carousel feature rather than provide a faithful, working port.

No runnable plugin was staged. Revisit when a compatible carousel API and complete intended card content/IDs are available. No active plugin, library, or package file was changed.
