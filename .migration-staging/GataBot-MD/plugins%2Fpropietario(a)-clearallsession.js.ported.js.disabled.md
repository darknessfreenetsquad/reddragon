# Quarantined: session-file deletion command

**Source:** `plugins/propietario(a)-clearallsession.js` from `GataNina-Li/GataBot-MD`<br>
**Aliases in source:** `del_reg_in_session_owner`, `clearallsession`, `deletegata`

This owner-command attempts to remove every entry in the hard-coded `./GataBotSession/` directory except `creds.json`, then reports the number removed. The source labels the handler owner-only and checks that it is running on the primary bot instance.

**Not ported.** This command destructively deletes authentication/session files. Removing those files can invalidate linked-device state or disrupt bot connectivity, and the target project’s session storage may differ. The original primary-instance check and framework-specific owner annotation are not sufficient safeguards for a target port. Per migration safety rules, this functionality is quarantined rather than made runnable. Do not activate or execute it as staged.

Source implementation imports Node.js built-ins `fs` and `path`; no target dependencies are required for this quarantine note. No matching session-clear command or alias collision was found in the inspected target staging/plugin search, so no duplicate group is assigned. If reconsidered, require explicit owner authorization, verify the precise session path, preview the affected files, and obtain explicit confirmation before any deletion.
