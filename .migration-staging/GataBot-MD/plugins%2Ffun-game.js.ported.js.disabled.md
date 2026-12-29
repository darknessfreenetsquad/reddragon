# Quarantined source: `plugins/fun-game.js`

**Status:** Quarantined; not runnable and not activated.

**Purpose:** Bundles rock-paper-scissors (including PvP challenges), coin toss, EXP/coin/diamond slot wagers, Tic-Tac-Toe room creation/join/deletion, and timed math questions.

**Declared command aliases:** `ppt`, `pvp`, `suit`, `suitpvp`, `launch`, `lanzar`, `luck`, `slot`, `apostar`, `slot1`, `slot2`, `slot3`, `tictactoe`, `ttc`, `ttt`, `xo`, `math`, `mates`, `matemáticas`, `matematicas`, `delttt`, `deltt`, `delxo`, `deltictactoe`. Note: `luck` appears in the declared matcher but has no corresponding handler branch in the inspected source.

This legacy handler depends on undeclared/global runtime state (`global.db`, `global.math`, `conn.suit`, `conn.game`), old message helpers and a relative `TicTacToe` import, and assumes a chat-level `game` toggle. The requested target context does not define a compatible game-session lifecycle, user-economy store contract, or room/move handling API. The Tic-Tac-Toe branch creates and joins rooms but relies on separate move handling; a related Tic-Tac-Toe migration note already exists at `plugins%2Ffun-_ttt.js.disabled.md`. If both are later implemented, avoid command collisions; consider a numbered entry such as `tictactoe2` only after reconciling the shared room/move lifecycle. The math-question branch also relies on shared global question state and pairs with the separately staged `mathanswer` handler.

The source directly changes EXP, coin, and diamond balances with inconsistent game branches and legacy payout behavior, making a mechanical port unsafe for the target economy. It also contains a dynamic `new Function` expression builder in math generation (fed from internally selected modes and generated operands in this source); that code is not carried forward. Rewrite the games against an explicit, validated target state/reward API before considering activation. No active plugin, library, or `package.json` was changed.

Source inspected: https://raw.githubusercontent.com/GataNina-Li/GataBot-MD/master/plugins/fun-game.js