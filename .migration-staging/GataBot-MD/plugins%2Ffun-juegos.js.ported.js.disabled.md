# Quarantined source behavior: `fun-juegos.js`

Source: `GataNina-Li/GataBot-MD/plugins/fun-juegos.js`.

The `doxxeo`, `doxxear`, `doxeo`, `doxear`, `doxxeame`, and `doxeame` command family is intentionally not included in the runnable port. Although the source simulates “doxxing” with fabricated network and identity-like values, it presents sensitive personal and device data as a successful disclosure and can normalize or encourage targeting real group members. Do not re-enable this behavior as written.

The port also omits source commands that publicly assign sexuality, sexual conduct, or degrading labels to group members (including `gay`, `gay2`, `lesbiana`, `pajero`, `pajera`, `puto`, `puta`, `prostituto`, `prostituta`, `toppajer@s`, `topput@s`, `toplind@s`, and `topgays`) and the insult-based `topgrasa`/`toplagrasa` and `toppanafresco(s)` rankings. These are excluded rather than mechanically translated because they can facilitate harassment or disclose/infer sensitive traits. The adapted module replaces the general group-ranking/game intent only with neutral random picks and pairings.

The original roulette’s account balance and premium-duration mutations are not ported. The staged `ruleta`/`ruletas`/`suerte` command is informational and does not modify user state. No moderation, admin, external media, or data-collection behavior is enabled.
