# RPG balance plugin — blocked

- **Source:** `plugins/rpg-balance.js` from the requested GataBot-MD repository.
- **Purpose:** Display a selected user's wallet and bank diamond balances and list related economy commands.
- **Source aliases:** `bal`, `diamantes`, `diamond`, `balance`.
- **Why this is not runnable here:** The source reads `global.db.data.users[who].limit` and `.banco` and uses `conn.getName(who)`. The REDDRAGON project has no matching RPG balance store or compatible accessor in its plugin context. Showing placeholder or fabricated balances would misrepresent user data, while adding a new economy store is outside this source-only port.
- **Action:** No runnable plugin was staged. Add a compatible, authoritative RPG user-data provider before adapting this feature. The listed aliases do not currently collide with active plugins.

This is a read-only display feature; it does not perform moderation, messaging campaigns, remote execution, credential access, or data deletion.