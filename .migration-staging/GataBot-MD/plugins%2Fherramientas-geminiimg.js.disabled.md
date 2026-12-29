# Quarantined source plugin: `plugins/herramientas-geminiimg.js`

**Status:** Quarantined; not runnable.

This plugin answers a text prompt about an image in the current or quoted message. The source downloads the image, uploads it through `../lib/uploadImage.js`, then calls `https://aemt.me/bardimg` with the hosted image URL and prompt and sends the returned answer.

The target project has no compatible image-upload helper available. The endpoint contract shown by the source requires a hosted image URL; replacing the helper with an invented upload method would risk broken behavior or unintended third-party disclosure. Therefore no executable port is staged. A safe port needs an explicitly approved, compatible upload provider and confirmation that sending user images to that provider is acceptable.

**Source aliases:** `bardimg`, `bardimage`, `geminiimg`, `geminiimage`, `geminimg`, `geminimage`.

**Source dependencies:** `node-fetch` and `../lib/uploadImage.js`. The target has Baileys media download support and Axios, but lacks the required upload helper. No owner/admin gate applies; this is a user-facing AI/image-analysis feature. The image is transmitted to an external uploader and AI endpoint, so privacy disclosure/consent should be considered before activation.
