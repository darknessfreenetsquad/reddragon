# Quarantined source: `plugins/afk-_afk.js`

**Status:** Quarantined; not runnable in the target plugin loader.

The inspected source is a passive `before`-message hook. It clears the sender's AFK marker when they next speak and replies when a message mentions or quotes someone marked AFK, including their reason and elapsed time. The target loader accepts only `{ commands: string[], async run(ctx) }` command plugins and does not expose the source's `global.db.data.users` store or `lenguajeGB` translations. Adapting this as a regular command would lose the passive-message behavior and the required AFK state contract, so no runnable port was staged.

To port safely, first provide a target-supported passive message-hook interface and a persistent per-user AFK state API, including the corresponding AFK-set command/state lifecycle. No target files were modified.