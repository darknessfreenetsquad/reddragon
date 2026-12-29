# Quarantined migration: RPG role announcements

**Source:** `plugins/rpg-role.js` from `GataNina-Li/GataBot-MD` (inspected as requested).

The source is entirely wrapped in a block comment, so it is inactive as written. It defines a level-to-role table and a legacy `handler.before` hook that detects a user's changed level-based role. On a change, the hook sends a congratulatory announcement—with profile-image preview metadata—to the globally configured `ch.ch1` destination.

This source is not a command plugin and does not expose the required `{ commands: string[], async run(ctx) }` interface. More importantly, activating its automatic shared-channel broadcast could emit repeated announcements without an explicit per-message user action or destination-specific authorization. It depends on legacy globals (`db.data.users`, `ch.ch1`, `accountsgb`, and `gataMenu`) and a legacy connection shape that are not established by the requested target context.

**Disposition:** Do not activate or translate into runnable code. A safe port would require an explicitly authorized, bounded announcement policy and confirmed destination semantics, or a user-invoked command that only reports the caller's role. No command aliases are defined by this source, so there is no alias collision to resolve.
