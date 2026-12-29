# Red Mini Bot

![Red Mini Bot banner](assets/red-mini-banner.jpeg)

Red Mini is an Express dashboard and WhatsApp bot. The dashboard and API run on the same server: `/status` is the control center, `/pair` generates a WhatsApp pairing code, and `/api/status` reports health.

## Clone the repository

```bash
git clone https://github.com/darknessfreenetsquad/reddragon.git
cd reddragon
npm ci
```

## Quick start: no Supabase required

Supabase is optional. By default, Red Mini stores WhatsApp credentials, Signal keys, linked numbers, settings, admins, and newsletters in the local `DATA_DIR` directory. Pair once, keep that directory persistent, and the bot restores the linked session after a restart.

1. Use Node.js 22 or newer and install dependencies with `npm ci`.
2. Copy `.env.example` to `.env`. The important setting is `DATA_DIR=./data`.
3. Start with `node --env-file=.env index.js` or `npm start`.
4. Open `/pair`, enter the full WhatsApp number with country code, and enter the generated code in WhatsApp under **Linked devices → Link a device → Link with phone number**.
5. After linking, the bot is ready for commands. The linked device appears as a Safari/macOS web session.

Keep `DATA_DIR` private. It contains WhatsApp session credentials and Signal keys. Do not commit, upload, or share it. Use HTTPS and protect the open dashboard with a private URL, reverse-proxy authentication, VPN, or network rules before public exposure.

## Deployment choices

### Heroku

This repository includes a `Procfile` with `web: node index.js`; Heroku supplies the `PORT` variable automatically. Create a Heroku app, connect it to this GitHub repository, and deploy the `main` branch. In **Settings → Config Vars**, set `OWNER_NUMBER`, `OWNER_NAME`, `DATA_DIR`, and any API keys you use. Heroku dyno filesystems are ephemeral, so configure Supabase for persistent WhatsApp credentials or expect to pair again after a dyno replacement. Set `WELCOME_MESSAGE` for group joins and `CONNECTION_WELCOME_MESSAGE` for the private connected notification. Run only one dyno against one session store.

Heroku cannot provide a lifetime uptime guarantee: dynos can be restarted, and an always-on dyno requires an active paid dyno plan. For reliable long-term operation, keep the WhatsApp credentials in Supabase and enable one web dyno; do not rely on `data/` inside the dyno as permanent storage. The bot is already a Node.js service, so adding a `speed.py` process would not make replies faster. Reply latency is dominated by WhatsApp and external downloader APIs; the bot avoids waiting on cosmetic reactions, uses bounded provider timeouts, and sends the first usable provider result.

### Railway

Railway is convenient for a quick developer deployment and automatically provides `PORT`. The local filesystem is not a permanent backup unless a persistent volume is attached. Attach a volume and set `DATA_DIR` to its mounted path, then redeploy. Without a volume, the bot can pair and run, but a container replacement may require pairing again.

### Render

Render works with a Node web service using `npm start`. Use a persistent disk and set `DATA_DIR` to the disk mount path. A free or ephemeral instance should be treated as disposable: the bot can run, but its local WhatsApp session may disappear after a rebuild or restart. Render’s HTTPS URL is suitable for the dashboard once access controls are added.

### Pterodactyl panels

Pterodactyl is a strong choice when you want the session files to remain on the server. Create a Node.js server, upload the repository, run `npm ci`, set the startup command to `npm start`, and allocate the server port. Set `DATA_DIR=./data` or another writable directory inside the server. The panel’s persistent server filesystem keeps the pairing credentials across normal restarts. Back up the `data` directory securely.

For any platform, run only one bot instance against one `DATA_DIR`. Multiple instances can overwrite credentials or compete for the same WhatsApp session.

## Optional Supabase mode

Supabase remains supported for operators who need shared persistence across instances. Set `SUPABASE_URL` and `SUPABASE_SECRET_KEY`, run [`schema.sql`](schema.sql), and the bot automatically uses Supabase instead of local JSON/files. It is not required for pairing or ordinary single-instance deployments.

## Music providers

- `.song <title or YouTube URL>` uses the Knightbot audio API. Knightbot is reserved for this command.
- `.play <title or YouTube URL>` uses XLICON's YouTube search and MP3 download endpoints.
- `.music <song or artist>` searches Audius, SoundCloud, Jamendo, Spotify, and Apple Music. Spotify and Apple Music use their official catalog APIs and return an official link or preview when available.

Keep provider credentials in the panel environment, never in GitHub. Hosted media links can expire quickly, so the bot downloads and sends them immediately.

The menu shows canonical commands only. `.tourl` is shown as the media URL command; the older `.to-url` alias remains functional but is hidden from the menu to avoid duplicate entries.

## Configuration

Set `OWNER_NUMBER` to an international phone number with digits only if you want instance-wide owner commands. Set `IMAGE_THEME=Redragon` to choose the default menu, ping, and welcome artwork. Set `WELCOME_MESSAGE` to customize the text sent when members join a group; it defaults to a friendly group welcome. Group admins can use `.welcome on` or `.welcome off` to control welcomes separately in each group; welcomes remain on by default. Set `CONNECTION_WELCOME_MESSAGE` to customize the private notification sent when the bot connects; it defaults to `Red Mini bot is connected and ready.`. The owner can run `.imagetheme` to list themes or `.imagetheme Goku` to switch artwork during the current process. Music uses a five-provider fallback through `.music <song or artist>`: Audius, SoundCloud, Jamendo, Spotify, and Apple Music. Provider-specific commands are `.audius`, `.soundcloud`, `.jamendo`, `.spotify`, and `.applemusic`. Empty provider credentials are skipped automatically.

Pakidev uses one secret: `PAKIDEV_API_KEY`. The blank `PAKIDEV_API_KEY=` line in [`.env.example`](.env.example) is the safe placeholder; copy that line into your ignored local `.env` and paste the value after `=`, or add `PAKIDEV_API_KEY` under **Environment Variables / Config Vars** in Railway, Render, Heroku, or your hosting panel. Get the key from [api.pakidev.com](https://api.pakidev.com/). Never commit a real key or send it in WhatsApp/chat.

With a key configured, `.ai <question>` / `.ask <question>`, `.aiimage <prompt>` (optional `--style=ghibli`), and `.aivideo <prompt>` (optional `--duration=8 --ratio=9:16 --image=<first-frame-url>`) use Pakidev. Pakidev documents 4–12-second 720p videos and a limit of 5 video generations per day per key. For the broader API catalog, use `.pakihelp` to browse 124 reviewed safe GET routes, or call one with `.paki <route> key=value [key=value ...]`; for example, `.paki /weather city=Durban`, `.paki /translate text=Hello to=si from=en`, or `.paki /moviebox/search q=Dark`. Some route parameter names are not fully specified in the provider's public cards, so use the exact documented `key=value` fields and expect that an undocumented route schema may need provider clarification. `.pakihelp downloaders` filters the list by category. Media links are sent as media when the response is recognizable; otherwise the bot returns the service response/links.

When `PAKIDEV_API_KEY` is present, overlapping commands—including supported social downloaders, Spotify/Apple Music, lyrics, weather/country, translation, URL shortening, Wikipedia, QR, wallpaper, and selected public-profile/look-up commands—are routed through Pakidev. If the key is absent, those commands continue using their existing providers; `.paki` always requires the key. The existing `.tts` command stays on its current provider because Pakidev's public route card and example disagree on GET versus POST. The bot does not expose unrestricted request/scraping/proxy tools, routes described as bypassing VIP/access restrictions, disposable OTP/email/phone access, voice cloning, bulk stalking/phone checks, IPTV stream catalogs, or WhatsApp channel-reaction actions as public commands. File-input routes without a documented safe upload contract are not included. The catalog pages do not provide complete parameter/response schemas for every route, and API responses have not been live-tested with a key.

Audius, SoundCloud, and Jamendo may return playable provider media when the response and licensing permit it. Spotify and Apple Music are catalog/link providers; they do not provide a general full-song MP3 API. The bot sends an official link or preview when full media is not available instead of pretending the download succeeded. Configure provider credentials in `.env` or your hosting environment; never commit them.

Group administrators can use `.add <@user|number>`, `.kick`, `.kickall`, `.mute`, `.open`, and `.adddescription`. `.groupinfo` reports the current group name, member/admin counts, owner, creation time, and description. `.groupstatus` publishes a group update to WhatsApp status. `.addstgroup <text>` sends a RED XMD status card to the current group, while the owner can use `.addstchannel <text>` with `NEWSLETTER_JID` configured. Reply to a view-once image, video, audio, document, or sticker and use `.vv` to reopen it as regular media. `.tgstickers <direct image URL>` converts a direct sticker image into a WhatsApp sticker. Media conversion commands are `.to-url`, `.to-doc`, `.to-music`, and `.to-sticker`; reply to the media when using them. `.spotify <song>` searches Spotify when Spotify credentials are configured. `.update` is an owner-only repository version checker: it reports new commits and tells each deployment owner to pull and restart safely; it never changes a running deployment remotely.

Automatic status viewing is enabled by default. The owner can run `.statusview` to inspect it, `.statusview on` or `.statusview off` to toggle viewing, `.statusview like on|off` to control reactions, and `.statusview emojis ❤️ 💗 🔥 🥰` to set the reaction list. The bot uses `❤️`, `💗`, `🔥`, and `🥰` by default. Anime search results are numbered; reply with `1`, `2`, `3`, and so on to receive the selected anime details.

`.movie <title>` or `.movies <title>` searches Lakiya's TheMovieBox API using `LAKIYA_API_KEY`. For a simple download, send `.movies dl <TheMovieBox detail link>`, then reply to the bot's prompt with `1`. That confirms the documented default request (season 1, episode 1, 720p, ID 1); the bot sends the returned video or download link. Advanced use remains available as `.movies dl <detail-url> <season> <episode> <quality> <id>`.

`.video <search words>` is an alias for `.ytsearch <search words>`; both run the same YouTube search and return the same kind of result. `.video` does not call Lakiya—the Lakiya search and download commands are `.movie` and `.movies`.



Image themes are stored in [`image-themes.json`](image-themes.json). The owner can run `.imagetheme` to list them or `.imagetheme <name>` to switch the artwork used for menu, ping, welcome, and alive responses. Image theme selection is the only theme system; outgoing text and media captions use the fixed compact RedDragon formatter.

## HTTP endpoints

- `GET /status` — dashboard.
- `GET /pair` — pairing form.
- `GET /api/status` — service health, storage mode, and masked linked sessions.
- `POST /code` — request a pairing code with JSON `{ "number": "27800000000" }`.
- `POST /code/connect-all` — reconnect saved local or Supabase sessions.

## Verification

Run `npm run check` and `npm test`. The tests cover HTML parsing, pairing and reconnect routes, local/Supabase auth persistence, plugins, command smoke paths, and response formatting.
