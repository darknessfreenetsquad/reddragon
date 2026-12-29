# Quarantined plugin: `plugins/prueba20.js`

- **Source command:** `prueba36` (case-insensitive).
- **Purpose:** Retrieves a random image and its name, author, and description from `module-gatadios`; the source appears intended to present a random yaoi image.
- **Why it is not runnable:** The only active action is `conn.sendEventV2(...)`, a source-framework-specific API with no demonstrated equivalent in the target Baileys context. The apparent image-and-caption `sendMessage` operation is commented out, so enabling it would change the source's active behavior. The source also imports `module-gatadios`, which is not installed or declared in the target project. No compatible catalog API can be confirmed from this source alone.
- **Safety/adaptation decision:** Do not activate. Porting would require guessing an image source and replacing the active event behavior. No package, active plugin, or project configuration was modified.
