# Baileys disconnect audit

## Findings

The pairing screenshot's `405 Method Not Allowed` appears as a WhatsApp stream-level `Connection Failure`, not an Express route-method error. The app now uses `junexbaileys@1.4.8`, requests the latest WhatsApp Web revision, accepts it only when marked latest and shaped as three integers, caches it for the process, and falls back to the package-bundled revision if lookup fails. Pairing uses the macOS/Chrome client identity. This is a targeted mitigation; a real pairing attempt is still required to confirm WhatsApp accepts the connection.

An earlier audit found that fetching a moving WhatsApp Web version on every reconnect could contribute to 408 reconnect loops. The current implementation avoids repeated lookups by caching the validated version for the process. See the [Baileys FAQ](https://baileys.wiki/faq) and its documented [reconnect-loop issue](https://github.com/WhiskeySockets/Baileys/issues/2777).

Credential writes are serialized: every `creds.update` schedules a save, and disconnect handling waits for pending saves before flushing credentials and scheduling a reconnect. Disconnect status extraction checks direct status fields and Baileys' `getErrorCodeFromStreamError` helper, and logs the disconnect object to distinguish errors such as 401, 408, 440, 500 and 515.

Moderation and group/Sudo plugin state now follows the same `DATA_DIR` as the local session store. This prevents those JSON settings from being stranded in the repository directory when deployment storage is mounted elsewhere.

## Other feature checks

- The owner-only `.button on|off` setting now controls interactive choices globally. With buttons enabled, the themed menu image, full categorized command layout, small-caps `ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs` / `ᴍᴀᴋᴇ ᴛʜɪɴɢs ᴄᴏᴏʟ` caption, and three command choices plus **Next** are sent together in one message. Button-off mode keeps the same image-first categorized layout without buttons. The theme selector also paginates three choices plus **Next**; music combines its metadata and audio/document actions in one message when enabled and sends audio directly when disabled. The setting defaults to on and reads the former menu-only key for backward compatibility.
- `.vv`/`.viewonce` and aliases recover quoted view-once media from the quoted payload or recent-message cache, with a 20 MB limit. Download recovery still depends on WhatsApp retaining/reproviding the original media.
- `.statusview` is owner-only and persists auto-view, auto-like and allowed reaction emoji settings.
- The conversational auto-reply handler and AI command/provider were removed. No Claude or Anthropic integration remains in the active code. The old `chatbot` config helpers were also removed; existing unrecognized stored fields are not actively read by a plugin.
- `.movie`/`.movies` currently calls TMDB directly using `TMDB_API_KEY` and displays up to five results with title, year, rating, short overview, and official TMDB page links. It does not call a custom movie API on the bot backend or return/download movie files.
- The active `.song` command searches YouTube and then calls Knightbot at `KNIGHT_API_URL`, falling back to `MEDIA_API_URL`, then the default. The base URL must implement `GET /api/download/ytaudio` with `apikey`, `format=128kbps` and `url` query parameters. `.play` uses a hard-coded XLICON service, and `.ytv1`/`.ytv2` use other hard-coded video providers. The code does not read a separate YouTube-backend IP/port variable; the screenshot's Knight API 403 shows an HTTP response from that configured provider path, but its exact authorization or API-contract cause needs the deployment variable names and backend route/schema. `PORT` is the bot's inbound web listener, not a YouTube API setting.

## Verification

Latest local verification after the restored menu layout: `npm run check` passed for all 82 JavaScript files; `npm test` passed 65/65 tests; and `git diff --check` passed. Tests cover the theme-image-first categorized menu with three attached command choices plus **Next**, button replies through the dispatcher, theme pagination, music's global toggle, API URL precedence, pairing lifecycle, view-once recovery, statusview persistence, storage paths and plugin aliases. All 4 tracked JSON files also parse.

## Deployment note

GitHub `main` is updated, but the hosting panel must pull the latest commit, install dependencies with Node 22 or newer, preserve `DATA_DIR`/session storage, and restart the process; no panel deployment is claimed. After deployment, request a fresh pairing code. If live version lookup fails, the app logs a warning and uses the bundled Baileys revision.

Before exposing the service publicly, protect the dashboard and control endpoints (including `/code/connect-all`) with proxy authentication, a VPN, or application-level authorization. The pairing API itself is intended to be reachable by users requesting a code.

## References

- [Baileys troubleshooting guide](https://baileys.wiki/advanced/troubleshooting)
- [Baileys FAQ](https://baileys.wiki/faq)
- [Baileys reconnect-loop issue](https://github.com/WhiskeySockets/Baileys/issues/2777)
