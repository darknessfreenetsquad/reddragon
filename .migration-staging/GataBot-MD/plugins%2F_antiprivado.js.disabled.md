# Quarantined source: `_antiprivado.js`

**Status: blocked from porting.** This source is a global `before(m, …)` message hook, not a callable command. The target loader requires `{ commands: string[], async run(ctx) }`, so converting it into a command would not preserve its behavior and could not safely enforce its per-message restrictions.

The hook counts messages in global user data, enforces a configured primary-bot rule in groups, exempts a hard-coded newsletter, skips a long list of command patterns, and—when anti-private mode is enabled—sends a one-time private warning to non-owner users and suppresses subsequent private messages. It also attempts autoread and depends on source-specific globals and APIs (`global.db`, `global.conns`, `mid`, `cuentas`, `conn.reply`, `m.text`, `m.isGroup`, and a `ws` socket state check) that are not part of the supplied target context.

No runnable plugin was produced. Do not activate this hook by wrapping it as a command; it requires a separately reviewed message-middleware design and explicit target support. The source’s anti-private behavior exempts owners, but affects ordinary private messages; its group primary-bot check can suppress messages from other bot connections. No external code execution, credential exfiltration, mass messaging, or session/data wipe behavior was found in the inspected source.
