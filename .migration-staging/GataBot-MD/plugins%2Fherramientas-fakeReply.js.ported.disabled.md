# Quarantined plugin: `herramientas-fakeReply.js`

- **Source:** `plugins/herramientas-fakeReply.js`
- **Aliases:** `fitnah`, `fakereply`, `fake`
- **Status:** Not ported; quarantined from activation.

This plugin takes text split around a mentioned participant and sends a fabricated reply attributed to that participant (or to a synthetic `0@s.whatsapp.net` identity). The source depends on a custom `conn.fakeReply` method. The target plugin context provides `socket.sendMessage` and does not expose a compatible `fakeReply` API. Recreating this by manufacturing quoted-message metadata would risk misleading group members about who authored a message, so no runnable port was produced.

No active plugin, library, or package file was changed. If a future implementation is desired, it should clearly label the content as fictional and avoid spoofing participant attribution.
