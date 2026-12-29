# Quarantined source: `_templateResponse.js`

**Status:** Not ported to a runnable plugin.

The source is a global message hook (`all(m, chatUpdate)`), not a command plugin. It scans the host's global plugin registry for command IDs embedded in interactive button/list replies, then synthesizes and emits a `messages.upsert` event so those commands run. The target loader accepts only `{ commands: string[], async run(ctx) }`; a command plugin cannot reliably receive arbitrary interactive replies or register the source's global event hook without changing the loader or active libraries. No active project files were changed.

This hook can dispatch commands selected through interactive UI—including potentially privileged commands depending on the source's `opts.restrict` condition—so it should not be made runnable without a compatible event-dispatch design and explicit authorization/moderation checks. To migrate it, implement a reviewed interactive-response dispatcher in the host architecture, validate the selected command and its permissions there, and avoid emitting synthetic events that bypass normal authorization.
