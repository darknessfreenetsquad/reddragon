# Quarantined source: `_simi.js`

- **Source:** `GataNina-Li/GataBot-MD/plugins/_simi.js`
- **Status:** Quarantined; not runnable and not activated.
- **Purpose:** Automatically replies to chat messages when the per-chat `simi` flag is enabled, while ignoring several message keywords.
- **Why it is quarantined:** This source is a `before` message hook, not a `{ commands, async run(ctx) }` command plugin, and depends on legacy globals that are not part of the target contract. It forwards user message text to remote services; its fallback additionally sends the sender's display name and translated message to Google Translate and Brainshop, and contains a hard-coded Brainshop API key. Adapting it as-is would preserve a risky third-party data flow and expose an embedded service credential. The main response path also references undefined `data` and `lol`, so its behavior is unreliable.
- **Safe next step:** Do not enable this file. A future chatbot port should require an explicitly configured, approved backend and disclose/limit what message data is sent; it should also use the target's command contract or an explicitly approved event-hook mechanism.
- **Aliases / duplicate note:** The source declares no command aliases. The target already has an `ai`/`ask` command family; this auto-reply feature is adjacent but not an alias of it.
