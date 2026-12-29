# Quarantined source: `plugins/_autodetec.js`

**Status:** Quarantined; no runnable plugin was generated.

The inspected source is a Baileys `handler.before` event hook, not a command plugin. The target loader requires `{ commands: string[], async run(ctx) }`, so this hook has no compatible command entry point and cannot be safely represented by that contract without inventing behavior or changing the loader.

The hook also contains unsafe/high-impact actions that must not be enabled in this migration:

- On a message-stub event of type `2`, it enumerates `./GataBotSession/` and unlinks files whose names contain the group/chat identifier. This is destructive session-data deletion.
- On participant join-request events, it automatically approves or rejects pending requests through `groupRequestParticipantsUpdate`; approval/rejection is a moderation action and the source does not require an owner/admin command authorization.

Other observed behavior includes group-change/admin notifications, welcome/goodbye messages, group invite-request notices, and configurable anti-fake prefix checks. These use source-project globals and helper modules that are not part of the target context contract. None of these event behaviors were fabricated into commands or activated.

**Source inspected:** https://raw.githubusercontent.com/GataNina-Li/GataBot-MD/master/plugins/_autodetec.js

**Dependencies referenced by the source:** `@whiskeysockets/baileys`, `chalk`, Node.js `fs` and `path`, relative module `./_content.js`, and multiple globals/helpers (`global.db`, `global.conn`, `mid`, `lenguajeGB`, `fkontak`, `gataMenu`, `wm`, `gt`, channel/group URLs, and others). Compatibility with the target project was not assumed.

**Aliases:** None; this is an event hook, not a command. No alias or duplicate command family applies.
