# Port blocked: premium-user removal

Source: `plugins/propietario(a)-del_vip.js` (plugin).

The command removes a mentioned or quoted user from `global.prems` and is owner-only in groups. The target project has no `global.prems` registry or compatible premium-status removal API. Its user-config helpers store unrelated settings, so adapting this command would risk changing the wrong data. No runnable plugin was staged.

Source aliases: `delprem`, `removeprem`, and `-prem`. No matching command family was found in the target project. If a premium registry is added later, require an owner check and group context before removal.
