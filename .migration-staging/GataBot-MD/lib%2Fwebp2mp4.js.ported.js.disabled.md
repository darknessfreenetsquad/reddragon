# Quarantined source: `lib/webp2mp4.js`

Status: **Quarantined — not runnable.** The inspected source exports `webp2mp4(source)` and `webp2png(source)`, delegating every conversion to `./ezgif-convert.js`. That helper is not present in the target project, and its API and behavior cannot be verified from this source file alone. No replacement conversion protocol has been invented.

The source can submit either input bytes or a URL to an external conversion service through the missing helper. Before porting, provide or explicitly approve a compatible helper and review its network and input-handling behavior. This is a library module, not a plugin; no command aliases apply. No active project files or package metadata were changed.
