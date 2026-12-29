# Migration blocked: `maker-txt.js`

**Source:** `plugins/maker-txt.js` from `GataNina-Li/GataBot-MD` (`master`)

This plugin accepts text from the command or a quoted message and asks the upstream FGMods `/api/maker/txt` endpoint to create an image, then sends that image back. Its implementation depends on the source bot's `global.API(...)` helper, an `apikey` credential, and source-specific globals such as `lenguajeGB` and `wm`. The supplied target contract does not define a compatible image-maker endpoint, credential/config helper, or image response interface, so replacing these with guessed APIs or credentials would not be a safe migration. The upstream behavior also transmits user-supplied text to a third-party service.

No runnable plugin was staged. Revisit only after an approved target-compatible maker service and its credential/config contract are identified; make the external text transfer clear to users. The source contains no detected arbitrary code execution, mass messaging, or destructive session/data wipe behavior.

Detected aliases: `txt`, `escribir`, `escribe`.
