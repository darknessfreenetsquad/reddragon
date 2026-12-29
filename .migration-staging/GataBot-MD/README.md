# GataBot-MD migration review archive

This directory preserves the approved review of 358 upstream files from the GataBot-MD `plugins/` and `lib/` trees. Filenames use percent-encoded source paths (for example, `plugins%2Ffoo.js.ported.js`) so the original paths remain identifiable without making these artifacts discoverable by REDDRAGON's active plugin loader.

## Inventory

- 230 `.ported.js` files are **review candidates**, not production-ready plugins. They have not all been adapted to REDDRAGON's runtime contracts, tested against its Baileys fork, or integrated with its command registry.
- 128 `.md` files record blocked, disabled, quarantined, or otherwise non-runnable decisions. Some retain a `.ported` marker in the original filename while intentionally remaining Markdown notes.
- No files in this directory are loaded by the application. Do not copy the directory wholesale into `plugins/` or `lib/`.

The notes preserve compatibility findings, missing dependencies/assets, duplicate-command observations, and security decisions. In particular, view-once bypass/forwarding behavior and other incompatible or high-risk features remain quarantined rather than being silently enabled.

## Activation process

For any candidate selected for future use: inspect its corresponding review notes and upstream source; adapt user-facing text and APIs to REDDRAGON; resolve command aliases against the active registry; verify authorization, dependency, network, and data-handling behavior; add focused tests; then move only that reviewed implementation into its proper active location. Keep the existing REDDRAGON theme and command contract (`commands[]` plus `run(ctx)`).

The release's active changes are made in the normal application files outside this archive. This review archive is included for traceability; its presence does not mean every upstream feature is implemented or enabled.
