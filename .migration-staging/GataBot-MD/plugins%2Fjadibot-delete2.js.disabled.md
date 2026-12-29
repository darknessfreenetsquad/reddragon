# Quarantined plugin: `plugins/jadibot-delete2.js`

**Status:** Quarantined; not ported or runnable.

The source registers the `msgespera` and `ds` commands (its help label says `deletebot`, which does not match the registered command pattern). It derives a chat identifier and deletes every file in `./GataBotSession/` whose name contains that identifier. This is a destructive session-data operation and could remove authentication/session files, so it must not be adapted into an active plugin. The source also sends a follow-up message asking the user to repeat a command several times.

The source has no visible owner/admin authorization check. Do not enable this behavior. If a future, explicitly approved feature needs session cleanup, design a separate narrowly scoped, owner-only workflow with backups and confirmation rather than reusing this deletion routine.

The target project’s active `plugins/` tree had no matching `jadibot` or deletion plugin registrations found. Existing staged `jadibot-broadcast` and `jadibot-codeToken` artifacts are adjacent family members, not duplicates of this deletion feature. No alias collision was found; `deletebot` is only a source help label, while the actual source aliases are `msgespera` and the overly generic `ds`.
