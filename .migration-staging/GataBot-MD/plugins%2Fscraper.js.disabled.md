# Quarantined: `plugins/scraper.js`

**Status:** Quarantined; not runnable or activated.

This source contains two scraper helpers: `sekaikomikDl(url)` extracts image URLs from a page, and `facebookDl(url)` submits a Facebook URL to fdownloader.net and collects download links by quality. It exports those functions, but does not implement the target loader contract (`{ commands: string[], async run(ctx) }`), so it has no command aliases to register.

The Sekaikomik helper applies `eval` to content extracted from a remotely fetched page. That executes remote-controlled input and is unsafe to port as runnable code. The Facebook helper also transmits a user-provided URL to a third-party downloader service. The file uses Cheerio and `node-fetch` with ESM imports/exports, which do not directly match the target CommonJS module format.

**Dependencies observed:** `cheerio`, `node-fetch`.
**Risk:** Critical due to remote-content `eval`; do not activate. A safe replacement would need to parse the page data without evaluation and should clearly disclose the third-party URL submission before any downloader integration.