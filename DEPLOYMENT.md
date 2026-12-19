# Redragon deployment guide

This guide describes a safe manual update from GitHub to a Pterodactyl-style Node.js panel.

## What belongs in GitHub

The repository stores the application source code, tests, `package.json`, and documentation. It must not store:

- `.env`
- `data/`
- `auth/`
- WhatsApp session credentials or Signal keys
- Supabase service-role keys
- Panel passwords, API tokens, SSH keys, or other deployment secrets
- `node_modules/`

The `data/` directory and `.env` on the panel are runtime state and configuration. Preserve them across every update.

### Ready-to-upload panel settings

The bot now has a built-in DFS API fallback, so the backend address does not have to be entered separately if you deploy this exact repository version. The fallback is:

```text
DFS_API_BASE_URL=http://93.177.64.145:6988
PORT=1312
```

If your panel uses environment variables, these are the recommended values (do not overwrite an existing working session folder):

```env
PORT=1312
DFS_API_BASE_URL=http://93.177.64.145:6988
DFS_BOT_API_KEY=
DATA_DIR=./data
IMAGE_THEME=Redragon
COMMAND_MODE=public
OWNER_NUMBER=
```

- Keep `OWNER_NUMBER` blank unless you want to configure the bot owner number; enter it in international digits format if needed.
- Leave `DFS_BOT_API_KEY` blank when the SourceAPI backend has no key configured. If the backend has a key, set the same secret on the bot panel. Never commit the key to GitHub.
- `TMDB_API_READ_ACCESS_TOKEN` belongs on the **SourceAPI backend panel**, not in the bot's environment.
- The panel's assigned listening port may override `PORT`; use the panel's allocated port if it requires one. Keep the bot's configured port unchanged otherwise.
- Node.js 22 or newer is required. Startup command: `npm start`.

# Manual update using the panel file manager

1. Open the repository on GitHub: <https://github.com/darknessfreenetsquad/reddragon>.
2. Select **Code → Download ZIP** for the `main` branch.
3. In the panel, stop the bot using the normal **Stop** control. Do not delete the server or its data directory.
4. If the panel has a file manager, upload the ZIP to `/home/container` and extract it in a temporary directory, such as `/home/container/reddragon-new`.
5. Copy the application files from the extracted repository into `/home/container`, replacing the old source files.
6. Do **not** replace or delete these existing panel items:
   - `/home/container/.env`
   - `/home/container/data/`
   - `/home/container/auth/` if it is used by the deployment
   - any provider-specific persistent storage directory
7. Do not upload `node_modules/` from a developer computer. Install dependencies on the panel with the panel console/startup mechanism, or use the provider's dependency install feature.
8. Keep the existing port and startup command exactly as configured:

   ```text
   npm start
   ```

9. Start the server again and check the panel console for a successful connection.
10. Open the bot health endpoint, if enabled, at `/api/status` and verify the WhatsApp session is restored. Do not pair again unless the session was intentionally removed.
11. Delete the temporary ZIP and extraction directory after confirming the bot works.

## Recommended update order

Before copying new files, make a private backup of `.env` and `data/`. Never upload that backup to GitHub or share it in chat. Then:

```text
Stop bot
Back up .env and data/
Upload/extract GitHub main branch
Overlay application files only
Preserve .env and data/
Install dependencies
Run syntax/tests if the panel supports a shell
Start with npm start
Check logs and /api/status
```

## Verification before deployment

Run these checks locally before uploading:

```bash
npm ci
npm run check
npm test
```

The panel must run only one bot process against one `DATA_DIR`. Starting two copies can corrupt or compete for the same WhatsApp session.

## Automatic deployment later

Automatic deployment is separate from this manual process. It requires the panel provider or server to expose at least one of:

- SSH/SFTP access
- a secure GitHub webhook
- a Pterodactyl API token with file and power permissions
- a native Git deployment feature

A GitHub Actions workflow can then validate `main`, upload the application files while preserving `.env` and `data/`, and restart only the bot. It should never restart the Pterodactyl panel or Wings for an ordinary bot code update. Store deployment credentials only in GitHub Actions secrets; never commit them.

The current third-party panel has not been configured for automatic deployment. Until an approved deployment access method is available, use the manual procedure above.
