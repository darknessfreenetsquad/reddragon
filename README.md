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

Heroku cannot provide a lifetime uptime guarantee: dynos can be restarted, and an always-on dyno requires an active paid dyno plan. For reliable long-term operation, keep the WhatsApp credentials in Supabase and enable one web dyno; do not rely on `data/` inside the dyno as permanent storage. The bot is already a Node.js service, so adding a `speed.py` process would not make replies faster. Provider-backed commands use the DFS API configured below; the bot keeps WhatsApp-native group and media operations in Baileys.

### Railway

Railway is convenient for a quick developer deployment and automatically provides `PORT`. The local filesystem is not a permanent backup unless a persistent volume is attached. Attach a volume and set `DATA_DIR` to its mounted path, then redeploy. Without a volume, the bot can pair and run, but a container replacement may require pairing again.

### Render

Render works with a Node web service using `npm start`. Use a persistent disk and set `DATA_DIR` to the disk mount path. A free or ephemeral instance should be treated as disposable: the bot can run, but its local WhatsApp session may disappear after a rebuild or restart. Render’s HTTPS URL is suitable for the dashboard once access controls are added.

### Pterodactyl panels

Pterodactyl is a strong choice when you want the session files to remain on the server. Create a Node.js server, upload the repository, run `npm ci`, set the startup command to `npm start`, and allocate the server port. Set `DATA_DIR=./data` or another writable directory inside the server. The panel’s persistent server filesystem keeps the pairing credentials across normal restarts. Back up the `data` directory securely.

For any platform, run only one bot instance against one `DATA_DIR`. Multiple instances can overwrite credentials or compete for the same WhatsApp session.

## Optional Supabase mode

Supabase remains supported for operators who need shared persistence across instances. Set `SUPABASE_URL` and `SUPABASE_SECRET_KEY`, run [`schema.sql`](schema.sql), and the bot automatically uses Supabase instead of local JSON/files. It is not required for pairing or ordinary single-instance deployments.

## DFS API and WhatsApp commands

The WhatsApp worker listens on `PORT=1312`. The DFS API listens on port `6988`. Set `DFS_API_BASE_URL` to the deployed HTTPS API origin and set `DFS_API_TOKEN` to the same private value as backend `DFS_BOT_API_TOKEN`. Keep both tokens and all provider credentials in the hosting panels, not in GitHub.

| Command(s) | DFS route | Behavior |
|---|---|---|
| `.weather`, `.forecast` | `GET /api/v1/bot/weather` | Open-Meteo current weather and one-day forecast. |
| `.country`, `.countryinfo` | `GET /api/v1/bot/country` | REST Countries v5 lookup; requires `REST_COUNTRIES_API_KEY`. |
| `.bible`, `.verse`, `.scripture`, `.kjv` | `GET /api/v1/bot/bible` | KJV verse lookup. |
| `.clip`, `.vlipsy` | `GET /api/v1/bot/clip` | Search the configured clip provider. |
| `.waifu`, `.anime2` | `GET /api/v1/bot/waifu` | Request an anime image. |
| `.tts`, `.texttospeech` | `GET /api/v1/bot/tts` | Request speech audio. |
| `.ytsearch` | `GET /api/v1/bot/youtube/search` | YouTube Data API metadata search; requires `YOUTUBE_DATA_API_KEY` and does not download media. |
| `.img` | `GET /api/v1/bot/images/search`, then `/api/v1/images/search` when Google is unconfigured or unavailable | Google Custom Search image mode when eligible credentials exist; otherwise Wikimedia Commons, labeled as the source. |
| `.music`, `.audius`, `.soundcloud`, `.jamendo`, `.spotify`, `.applemusic`, `.play`, `.song` | `GET /api/v1/bot/music/search` | DFS-side provider search. `.play` and `.song` select Audius. Optional providers require their own backend credentials. |
| `.musicaudio`, `.musicdoc` | `GET /api/v1/bot/music/stream` | Send audio returned through a short-lived DFS token when a provider stream is available. |
| `.download`, `.ytv1`, `.ytv2`, `.ytvideo`, `.ytaudio`, `.fb`, `.facebook`, `.instagram`, `.ig`, `.tiktok`, `.tt`, `.twitter`, `.tw`, `.pinterest`, `.pin`, `.reddit`, `.rd` | `GET /api/v1/download/inspect` or `/api/v1/youtube` | Metadata inspection only. These commands do not download platform media. |
| `.tourl`, `.to-url` | `POST /api/v1/bot/upload` | Upload replied-to media through DFS to Catbox. |
| `.movie`, `.movies` | `GET /api/v1/movies` | TMDB search and title metadata; requires `TMDB_API_READ_ACCESS_TOKEN`. |

Google image search needs an existing eligible Google project, `GOOGLE_CSE_API_KEY`, and `GOOGLE_CSE_ID`. Google has announced closure of this API on 2027-01-01. Real Hugging Face inference needs backend `HF_TOKEN`, `HF_CHAT_MODEL`, and (for image generation) `HF_IMAGE_ENDPOINT_URL`.

The DFS provider routes received contract-test coverage. On 2026-12-13, the Audius search and stream path returned HTTP 200 in a sandbox integration check. The other optional music providers and credential-gated Google, YouTube, TMDB, country, and Hugging Face routes need configured credentials and separate live checks. No public production deployment or WhatsApp worker connection is claimed.

The menu shows canonical commands only. `.tourl` is shown as the media URL command; the older `.to-url` alias remains functional but is hidden from the menu to avoid duplicate entries.

## Configuration

Set `OWNER_NUMBER` to an international phone number with digits only if you want instance-wide owner commands. Set `IMAGE_THEME=Redragon` to choose the default menu, ping, and welcome artwork. Set `WELCOME_MESSAGE` to customize the text sent when members join a group; it defaults to `Enjoy the group.`. Set `CONNECTION_WELCOME_MESSAGE` to customize the private notification sent when the bot connects; it defaults to `Red Mini bot is connected and ready.`. The owner can run `.imagetheme` to list themes or `.imagetheme Goku` to switch artwork during the current process. Use the DFS integration table above for provider credentials and command-to-route mappings.

The music plugin sends the provider’s official link when DFS returns metadata without a stream token. It does not present metadata as a completed audio download. Configure optional provider credentials on the DFS backend only.

Group administrators can use `.add <@user|number>`, `.kick`, `.kickall`, `.mute`, `.open`, and `.adddescription`. `.groupinfo` reports the current group name, member/admin counts, owner, creation time, and description. `.groupstatus` publishes a group update to WhatsApp status. `.addstgroup <text>` sends a RED XMD status card to the current group, while the owner can use `.addstchannel <text>` with `NEWSLETTER_JID` configured. Reply to a view-once image, video, audio, document, or sticker and use `.vv` to reopen it as regular media. `.tgstickers <direct image URL>` converts a direct sticker image into a WhatsApp sticker. Media conversion commands are `.to-url`, `.to-doc`, `.to-music`, and `.to-sticker`; reply to the media when using them. `.spotify <song>` searches Spotify when Spotify credentials are configured. `.update` is an owner-only repository version checker: it reports new commits and tells each deployment owner to pull and restart safely; it never changes a running deployment remotely.

Automatic status viewing is enabled by default. The owner can run `.statusview` to inspect it, `.statusview on` or `.statusview off` to toggle viewing, `.statusview like on|off` to control reactions, and `.statusview emojis ❤️ 💗 🔥 🥰` to set the reaction list. The bot uses `❤️`, `💗`, `🔥`, and `🥰` by default. Anime search results are numbered; reply with `1`, `2`, `3`, and so on to receive the selected anime details.

Movie search is available with `.movie <title>` or `.movies <title>` when backend `TMDB_API_READ_ACCESS_TOKEN` is configured. Results include official TMDB title pages; the bot does not download movie files.



Image themes are stored in [`image-themes.json`](image-themes.json). The owner can run `.imagetheme` to list them or `.imagetheme <name>` to switch the artwork used for menu, ping, welcome, and alive responses. Image theme selection is the only theme system; outgoing text and media captions use the fixed compact RedDragon formatter.

## HTTP endpoints

- `GET /status` — dashboard.
- `GET /pair` — pairing form.
- `GET /api/status` — service health, storage mode, and masked linked sessions.
- `POST /code` — request a pairing code with JSON `{ "number": "27800000000" }`.
- `POST /code/connect-all` — reconnect saved local or Supabase sessions.

## Verification

Run `npm run check` and `npm test`. The tests cover HTML parsing, pairing and reconnect routes, local/Supabase auth persistence, plugins, command smoke paths, and response formatting.
