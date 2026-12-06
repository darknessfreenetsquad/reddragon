# Baileys disconnect audit

## Findings

The strongest repository-level cause of early reconnects was the unconditional call to `fetchLatestWaWebVersion()` every time a socket was created. Baileys recommends using the version bundled with the installed package by default rather than fetching a moving version on every connection. A fetched revision can be unavailable, incompatible, or older than a previously working revision. This can create 408 timeout loops during reconnects. See the [Baileys FAQ](https://baileys.wiki/faq) and the documented [reconnect-loop issue](https://github.com/WhiskeySockets/Baileys/issues/2777).

The second concrete risk was credential persistence. The old `creds.update` handler started `saveCreds()` without serializing writes. A disconnect could therefore flush auth state while a previous credential write was still in progress. The official [Baileys troubleshooting guide](https://baileys.wiki/advanced/troubleshooting) requires saving credentials on every `creds.update`; this implementation now serializes saves and waits for the pending save before flushing and scheduling a reconnect.

The old status-code extraction only checked `error.output.statusCode`. The patched code also checks direct status fields and Baileys' `getErrorCodeFromStreamError` helper, then logs the complete disconnect error object. This makes 401 logged-out sessions, 408 timeouts, 440 replacement, 500 bad sessions, and 515 restart-required events easier to distinguish. A 515 after QR pairing is expected and should reconnect; a 401 remains non-retryable.

The panel or deployment environment can also cause apparent downtime when it stops the Node process, loses its filesystem, runs duplicate instances against one WhatsApp session, or does not preserve `DATA_DIR`/Supabase credentials. The repository keeps the existing dynamic `PORT` behavior and does not change downloader providers or group commands. This sandbox did not have a verified panel deployment mechanism, so no panel deployment is claimed.

## Changes applied

- Removed the obsolete AI helper functions and exports from `lib/api.js`.
- Removed stale `.ai` documentation and the obsolete AI test mock.
- Added owner-only `.button on` and `.button off` with persistence through the existing user configuration backend.
- Added the button command to the Owner menu category.
- Menu buttons remain enabled by default. When `MENU_BUTTONS_ENABLED` is false, the same menu artwork and layout are sent without the clickable button payload.
- Changed Baileys version handling to use the installed package default. `WA_FETCH_LATEST_VERSION=true` is an explicit opt-in only; a fetched version is accepted only when marked latest and is cached for the process.
- Serialized credential writes and waited for the pending write before auth flush/reconnect.
- Added focused tests for the toggle and menu behavior.

## Verification

The following checks passed on commit `46e59c0`:

- `npm run check`
- `node --test test/button-menu.test.js test/pairing.test.js`
- `npm test` — 62 passed, 0 failed
- `git diff --check`
- GitHub push to `origin/main` completed without force-pushing.

## Deployment note

GitHub is updated. The panel still needs to pull commit `46e59c0`, install dependencies with the panel's Node 20 environment, preserve the existing port and session storage, and restart the process. Do not enable `WA_FETCH_LATEST_VERSION` unless there is a specific reason to test live version resolution. Rotate any panel password previously shared in chat before using panel access again.

## References

[1]: https://baileys.wiki/advanced/troubleshooting "Baileys troubleshooting"
[2]: https://baileys.wiki/faq "Baileys FAQ"
[3]: https://github.com/WhiskeySockets/Baileys/issues/2777 "Baileys reconnect loop issue"
