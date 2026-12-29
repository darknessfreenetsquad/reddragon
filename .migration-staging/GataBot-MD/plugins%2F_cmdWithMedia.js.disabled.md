# Quarantined: `_cmdWithMedia.js`

**Source:** `plugins/_cmdWithMedia.js` (GataBot-MD)

This file is a global message hook, not a command plugin: it has no command aliases or `run(ctx)` entry point. It scans non-command text for local/global keyword matches and automatically sends stored content (including stickers, media, locations, contacts, buttons, links, or text). It also looks up sticker SHA-256 hashes and emits a synthesized `messages.upsert` event using stored text.

It is not safe to port as a standalone `commands/run(ctx)` plugin without changing behavior and verifying the host's authorization model. In particular, replaying stored text as an inbound event can cause downstream command handlers to execute under an artificial message context; the original code does not establish owner/admin authorization for that path. It also depends on legacy globals (`global.db`, `gt`, `vs`, `accountsgb`, `imagen1`), custom `this.sendFile`/message wrapper methods, and storage files `database/globalContent.json` and `database/localContent.json` whose schemas and trust boundaries are not established here.

No runnable code was staged. Review and redesign as a narrowly scoped, explicitly authorized feature before activation; do not replay stored message text as an inbound command event.