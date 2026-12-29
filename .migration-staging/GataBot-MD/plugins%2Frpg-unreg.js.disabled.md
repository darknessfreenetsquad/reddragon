# Quarantined: `plugins/rpg-unreg.js`

**Status:** Disabled; not ported as runnable code.

This plugin implements `unreg` / `unregister` using the user's serial number as a confirmation token. It then clears registration flags and profile fields (`name`, `age`, `gender`, identity, hobby, description, and related registration state) and resets a premium-limit field. That is a destructive user-data reset. Per migration safety requirements, this behavior is quarantined rather than made runnable.

The source relies on legacy globals (`global.db`, `m.sender`) and an ES-module `crypto` import. No active plugin, library, or package file was modified. Review the intended data-retention policy and require explicit, auditable confirmation before implementing any safer account deregistration flow.
