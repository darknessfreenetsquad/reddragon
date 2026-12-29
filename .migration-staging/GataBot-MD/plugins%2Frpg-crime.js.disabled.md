# Quarantined plugin: `plugins/rpg-crime.js`

**Status:** Not ported; do not load or activate.

This source implements a group crime/robbery game that grants or removes persistent XP, diamonds, and coins, and applies a one-hour per-user cooldown. It also randomly selects a group member as a robbery target and may deduct XP from that member.

A safe, faithful port is blocked because the target loader context described for REDDRAGON does not provide the persistent per-user economy, cooldown, or participant data APIs this feature requires. Replacing these with process-local state would lose balances/cooldowns on restart and would not preserve the source behavior. The source also relies on legacy globals and contains fragile error-handler-based balance mutations, so those assumptions cannot be carried over safely without an explicit compatible persistence contract.

Before reconsidering this plugin, provide a documented persistent economy API and define whether player-to-player theft is permitted or opt-in. No runnable code is included. The source exposes the case-insensitive command alias `crime`; no matching command alias was found in the inspected local plugins. This is a game/economy interaction, not a moderation feature.