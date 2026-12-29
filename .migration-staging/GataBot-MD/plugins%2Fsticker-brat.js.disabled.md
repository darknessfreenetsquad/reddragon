# Brat sticker plugin — blocked from porting

**Source:** `GataNina-Li/GataBot-MD/plugins/sticker-brat.js`<br>
**Command:** `brat <text>`

The source turns user-provided text into a Brat-style sticker and sends it to the chat. It relies on the source bot’s `global.API('caliphdev', '/api/brat', { text })` provider resolver, then passes the returned URL to its ESM `../lib/sticker.js` helper and sends the result through the source bot’s `conn.sendFile` API.

This target has a compatible CommonJS sticker helper (`lib/sticker.js`) and Baileys sending can be adapted, but its `config.js` API map does not define a `caliphdev` provider or Brat endpoint, and the fetched source does not disclose the provider’s base URL. Substituting a guessed endpoint or unrelated provider would not be a faithful/safe port. Therefore no runnable plugin was staged. Add or explicitly approve a documented Brat API endpoint/configuration before adapting this command. The source sends the supplied text to a third-party service, so users should be informed of that data flow if the command is later enabled.

No existing `brat` reference was found in the target’s active plugin JavaScript files during the duplicate check. This command is not an admin/moderation feature. No active files or package metadata were changed.
